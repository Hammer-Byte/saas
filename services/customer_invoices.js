import { CONSTANTS, filer } from "@hammerbyte/utils";
import { AUTHORITIES } from "../constants.js";
import { getReadableDate } from "../libs/date.js";
import { hasAuthority } from "../libs/app_page.js";
import transporter from "../libs/transporter.js";
import {
    buildInvoiceBillStatusHtml,
    buildInvoiceCustomerDetailsHtml,
    buildInvoiceItemsHtml,
    generateInvoicePdf,
    resolveInvoiceNumber,
    resolveInvoicePdfFileName,
    resolveInvoiceTemplateAssets,
} from "../libs/invoicer.js";
import { formatCurrency } from "../libs/utils.js";
import { isInvoiceFullyPaid } from "../libs/invoice_open.js";
import { getCustomerById } from "../db/customers.js";
import { getCustomerEmailsByCustomerId } from "../db/customer_emails.js";
import { getCustomerPhonesByCustomerId } from "../db/customer_phones.js";
import { getCustomerProjectById } from "../db/customer_projects.js";
import {
    createCustomerInvoice,
    deleteCustomerInvoiceById,
    getCustomerInvoiceById,
    updateCustomerInvoiceById,
    updateCustomerInvoiceTotalById,
} from "../db/customer_invoices.js";
import {
    createInvoiceItem,
    getInvoiceItemsByCustomerInvoiceId,
    getInvoiceItemsTotalByCustomerInvoiceId,
} from "../db/invoice_items.js";
import { getInvoicePaymentsTotalByCustomerInvoiceId } from "../db/invoice_payments.js";
import { getProjectApplicationsByProjectId } from "../db/project_applications.js";
import { getAllApplicationServicesByApplicationId } from "../db/application_services.js";
import {
    getMailsByApplicationServiceIdForInvoice,
} from "../db/mails.js";
import { getServiceById } from "../db/services.js";
import { getTotalFileSizeByApplicationServiceIdAndDateRange } from "../db/files.js";
import { updateFileSizesByApplicationServiceId } from "./bucketizer.js";
import { getCurrentUser } from "./authentication.js";

const { SERVICES } = CONSTANTS.SAAS;

export function canUseInvoices(currentUser) {
    if (!currentUser?.id) {
        return false;
    }
    return hasAuthority(currentUser.authorities, AUTHORITIES.USE_PAGE_INVOICES);
}

export function canManageInvoices(currentUser) {
    if (!currentUser?.id) {
        return false;
    }
    return hasAuthority(currentUser.authorities, AUTHORITIES.MANAGE_INVOICES);
}

export async function requireInvoiceReader({ cookie, set }) {
    const currentUser = await getCurrentUser({ cookie });
    if (!currentUser?.id) {
        set.status = 401;
        return { error: "Unauthorized", currentUser: null };
    }
    if (!canUseInvoices(currentUser)) {
        set.status = 403;
        return { error: "You do not have access to invoices", currentUser };
    }
    return { currentUser };
}

export async function requireInvoiceManager({ cookie, set }) {
    const currentUser = await getCurrentUser({ cookie });
    if (!currentUser?.id) {
        set.status = 401;
        return { error: "Unauthorized", currentUser: null };
    }
    if (!canManageInvoices(currentUser)) {
        set.status = 403;
        return { error: "You do not have permission to manage invoices", currentUser };
    }
    return { currentUser };
}

export async function updateCustomerInvoiceTotal({ id }) {
    const total = await getInvoiceItemsTotalByCustomerInvoiceId({ customer_invoice_id: id });
    const gst = Math.round(total * 0.18 * 100) / 100;
    await updateCustomerInvoiceTotalById({ id, total, gst });
}

export async function getCustomerInvoiceHtml({ id }) {
    const invoice = await getCustomerInvoiceById({ id });
    if (!invoice) {
        return null;
    }

    const customer = await getCustomerById({ id: invoice.customer_id });
    const customerPhones = await getCustomerPhonesByCustomerId({
        customer_id: invoice.customer_id,
    });
    const customerEmails = await getCustomerEmailsByCustomerId({
        customer_id: invoice.customer_id,
    });
    const items = await getInvoiceItemsByCustomerInvoiceId({
        customer_invoice_id: invoice.id,
    });
    const amountPaid = await getInvoicePaymentsTotalByCustomerInvoiceId({
        customer_invoice_id: invoice.id,
    });

    const subTotal = Number(invoice.total || 0);
    const gst = Number(invoice.gst || 0);
    const grandTotal = subTotal + gst;
    const amountDue = Math.max(grandTotal - amountPaid, 0);

    let billStatus = "due";
    if (isInvoiceFullyPaid({ ...invoice, paid_total: amountPaid })) {
        billStatus = "paid";
    } else if (amountPaid > 0) {
        billStatus = "partial";
    }

    const invoiceNumber = resolveInvoiceNumber({
        hbt_sequence: invoice.hbt_sequence,
        id: invoice.id,
    });

    const html = filer.prepareTemplated("templates/invoice.html", {
        invoice_label: invoice.hbt_sequence != null ? "Invoice" : "Proforma",
        invoice_number: invoiceNumber,
        customer_details: buildInvoiceCustomerDetailsHtml({
            name: customer?.company || customer?.full_name,
            phone: customerPhones.join(", "),
            email: customerEmails.join(", "),
            pan_gst: customer?.pan_gst,
        }),
        invoice_date: getReadableDate("DD/MM/YYYY", invoice.created_on),
        due_date: getReadableDate("DD/MM/YYYY", invoice.due_date),
        bill_status: buildInvoiceBillStatusHtml(billStatus),
        items: buildInvoiceItemsHtml(items),
        sub_total: formatCurrency(subTotal),
        gst: formatCurrency(gst),
        total: formatCurrency(grandTotal),
        amount_paid: formatCurrency(amountPaid),
        amount_due: formatCurrency(amountDue),
    });

    return resolveInvoiceTemplateAssets(html);
}

export async function getCustomerInvoicePdf({ params, cookie, set }) {
    const gate = await requireInvoiceReader({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const invoice = await getCustomerInvoiceById({ id: params.id });
    if (!invoice) {
        set.status = 404;
        return { error: "Invoice not found" };
    }

    const html = await getCustomerInvoiceHtml({ id: params.id });
    if (!html) {
        set.status = 404;
        return { error: "Invoice not found" };
    }

    const pdf = await generateInvoicePdf(html);
    const fileName = resolveInvoicePdfFileName({
        hbt_sequence: invoice.hbt_sequence,
        id: invoice.id,
    });

    set.headers["Content-Type"] = "application/pdf";
    set.headers["Content-Disposition"] = `attachment; filename="${fileName}"`;
    return pdf;
}

export async function buildCustomerInvoiceReminderEmail({ invoice }) {
    const customer = await getCustomerById({ id: invoice.customer_id });
    const amountPaid = await getInvoicePaymentsTotalByCustomerInvoiceId({
        customer_invoice_id: invoice.id,
    });
    const invoiceNumber = resolveInvoiceNumber({
        hbt_sequence: invoice.hbt_sequence,
        id: invoice.id,
    });
    const pdfFileName = resolveInvoicePdfFileName({
        hbt_sequence: invoice.hbt_sequence,
        id: invoice.id,
    });
    const grandTotal = Number(invoice.total || 0) + Number(invoice.gst || 0);
    const documentLabel = invoice.hbt_sequence != null ? "Invoice" : "Proforma";
    const bodyHtml = filer.prepareTemplated("templates/invoice_reminder.html", {
        invoice_label: documentLabel,
        invoice_label_lower: documentLabel.toLowerCase(),
        invoice_number: invoiceNumber,
        customer_name: customer?.company || customer?.full_name || "--",
        invoice_date: getReadableDate("DD/MM/YYYY", invoice.created_on),
        due_date: getReadableDate("DD/MM/YYYY", invoice.due_date),
        amount_due: formatCurrency(Math.max(grandTotal - amountPaid, 0)),
        app_name: "HammerByte",
    });

    return {
        invoiceNumber,
        pdfFileName,
        subject: `${documentLabel} reminder — ${invoiceNumber}`,
        bodyHtml,
    };
}

export async function addCustomerInvoiceReminder({ params, body, cookie, set }) {
    const gate = await requireInvoiceManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const invoice = await getCustomerInvoiceById({ id: params.id });
    if (!invoice) {
        set.status = 404;
        return { error: "Invoice not found" };
    }

    const paid_total = await getInvoicePaymentsTotalByCustomerInvoiceId({
        customer_invoice_id: invoice.id,
    });
    if (isInvoiceFullyPaid({ ...invoice, paid_total })) {
        set.status = 400;
        return { error: "Invoice is fully paid" };
    }

    const customerEmails = await getCustomerEmailsByCustomerId({
        customer_id: invoice.customer_id,
    });
    if (!customerEmails.length) {
        set.status = 400;
        return { error: "No customer emails" };
    }

    const customerEmailSet = new Set(customerEmails);
    const selectedEmails = body.emails.filter((email) => customerEmailSet.has(email));
    if (!selectedEmails.length) {
        set.status = 400;
        return { error: "No valid customer emails selected" };
    }

    const subject = String(body.subject || "").trim();
    const reminderBody = String(body.body || "").trim();
    if (!subject || !reminderBody) {
        set.status = 400;
        return { error: "Subject and body are required" };
    }

    const reminderEmail = await buildCustomerInvoiceReminderEmail({ invoice });
    const html = await getCustomerInvoiceHtml({ id: invoice.id });
    const pdf = await generateInvoicePdf(html);

    for (const email of selectedEmails) {
        transporter.transport({
            recipient: email,
            subject,
            body: reminderBody,
            html_enabled: true,
            attachments: [
                {
                    filename: reminderEmail.pdfFileName,
                    content: pdf,
                    contentType: "application/pdf",
                },
            ],
        });
    }

    set.status = 200;
    return { message: "Reminder sent" };
}

export async function addCustomerInvoice({ body, cookie, set }) {
    const gate = await requireInvoiceManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const customer = await getCustomerById({ id: body.customer_id });
    if (!customer) {
        set.status = 400;
        return { error: "Customer not found" };
    }

    const project = await getCustomerProjectById({ id: body.project_id });
    if (!project) {
        set.status = 400;
        return { error: "Customer project not found" };
    }

    if (project.customer_id !== customer.id) {
        set.status = 400;
        return { error: "Project does not belong to this customer" };
    }

    const id = await createCustomerInvoice({
        customer_id: customer.id,
        project_id: project.id,
        due_date: body.due_date,
    });

    for (const row of body.items) {
        await createInvoiceItem({
            ...row,
            customer_invoice_id: id,
            item: row.item.trim(),
        });
    }

    await updateCustomerInvoiceTotal({ id });

    const invoice = await getCustomerInvoiceById({ id });
    const items = await getInvoiceItemsByCustomerInvoiceId({ customer_invoice_id: id });

    set.status = 201;
    return {
        message: "Proforma created",
        invoice,
        items,
    };
}

export async function updateCustomerInvoice({ body, cookie, set }) {
    const gate = await requireInvoiceManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const existingInvoice = await getCustomerInvoiceById({ id: body.id });
    if (!existingInvoice) {
        set.status = 404;
        return { error: "Invoice not found" };
    }

    await updateCustomerInvoiceById({
        ...existingInvoice,
        ...body,
    });

    const invoice = await getCustomerInvoiceById({ id: body.id });

    set.status = 200;
    return { message: "Customer invoice updated", invoice };
}

export async function deleteCustomerInvoice({ params, cookie, set }) {
    const gate = await requireInvoiceManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const existingInvoice = await getCustomerInvoiceById({ id: params.id });
    if (!existingInvoice) {
        set.status = 404;
        return { error: "Invoice not found" };
    }

    await deleteCustomerInvoiceById({ id: existingInvoice.id });
    set.status = 204;
}

export async function getServiceUsagesForProject({ project_id, start_date, end_date }) {
    const applications = await getProjectApplicationsByProjectId({ project_id });
    const serviceUsages = [];

    for (const application of applications) {
        const applicationServices = await getAllApplicationServicesByApplicationId({
            application_id: application.id,
        });

        for (const applicationService of applicationServices) {
            if (![SERVICES.MAILER, SERVICES.BUCKETIZER].includes(applicationService.title)) {
                continue;
            }

            const service = await getServiceById({ id: applicationService.service_id });
            if (!service) {
                continue;
            }

            const range = { application_service_id: applicationService.id, start_date, end_date };
            let quantity;
            if (applicationService.title === SERVICES.MAILER) {
                quantity = await getMailsByApplicationServiceIdForInvoice(range);
            } else {
                await updateFileSizesByApplicationServiceId(range);
                quantity = await getTotalFileSizeByApplicationServiceIdAndDateRange(range);
            }
            if (quantity <= 0) {
                continue;
            }

            const cost = Number(service.cost);
            serviceUsages.push({
                application_title: application.title,
                service_title: service.title,
                quantity,
                cost,
                amount: Math.round(cost * quantity * 100) / 100,
            });
        }
    }

    return serviceUsages;
}

export async function getCustomerInvoiceServiceUsage({ params, query, cookie, set }) {
    const gate = await requireInvoiceManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const existingInvoice = await getCustomerInvoiceById({ id: params.id });
    if (!existingInvoice) {
        set.status = 404;
        return { error: "Proforma not found" };
    }

    const { start_date, end_date } = query;
    if (start_date > end_date) {
        set.status = 400;
        return { error: "Start date must be on or before end date" };
    }

    const serviceUsages = await getServiceUsagesForProject({
        project_id: existingInvoice.project_id,
        start_date,
        end_date,
    });

    set.status = 200;
    return { serviceUsages };
}

export async function addCustomerInvoiceServiceUsage({ params, body, cookie, set }) {
    const gate = await requireInvoiceManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const existingInvoice = await getCustomerInvoiceById({ id: params.id });
    if (!existingInvoice) {
        set.status = 404;
        return { error: "Proforma not found" };
    }

    if (existingInvoice.hbt_sequence != null) {
        set.status = 400;
        return { error: "Service usage can only be added to a proforma" };
    }

    const { start_date, end_date } = body;
    if (start_date > end_date) {
        set.status = 400;
        return { error: "Start date must be on or before end date" };
    }

    const serviceUsages = await getServiceUsagesForProject({
        project_id: existingInvoice.project_id,
        start_date,
        end_date,
    });
    if (!serviceUsages.length) {
        set.status = 400;
        return { error: "No service usage found in this date range" };
    }

    const period = `${getReadableDate("DD/MM/YYYY", start_date)} to ${getReadableDate("DD/MM/YYYY", end_date)}`;

    for (const usage of serviceUsages) {
        await createInvoiceItem({
            customer_invoice_id: existingInvoice.id,
            item: `Service Usage - ${usage.service_title.toUpperCase()} (${period})`,
            cost: usage.cost,
            quantity: usage.quantity,
        });
    }

    await updateCustomerInvoiceTotal({ id: existingInvoice.id });

    set.status = 200;
    return { message: `Added ${serviceUsages.length} service usage item(s)` };
}
