import {
    assignNextHbtSequence,
    getCustomerInvoiceById,
} from "../db/customer_invoices.js";
import {
    createInvoicePayment,
    deleteInvoicePaymentById,
    getInvoicePaymentById,
    getInvoicePaymentsTotalByCustomerInvoiceId,
    updateInvoicePaymentById,
} from "../db/invoice_payments.js";
import { isInvoiceFullyPaid } from "../libs/invoice_open.js";
import { requireInvoiceManager } from "./customer_invoices.js";

async function rejectIfInvoiceFullyPaid({ invoice, set }) {
    const paid_total = await getInvoicePaymentsTotalByCustomerInvoiceId({
        customer_invoice_id: invoice.id,
    });
    if (isInvoiceFullyPaid({ ...invoice, paid_total })) {
        set.status = 400;
        return { error: "Invoice is fully paid" };
    }
    return null;
}

async function maybeAssignHbtSequence({ invoiceId }) {
    const invoice = await getCustomerInvoiceById({ id: invoiceId });
    if (!invoice || invoice.hbt_sequence != null) {
        return;
    }

    const amountPaid = await getInvoicePaymentsTotalByCustomerInvoiceId({
        customer_invoice_id: invoiceId,
    });

    if (amountPaid > 0) {
        await assignNextHbtSequence({ id: invoiceId });
    }
}

export async function addInvoicePayment({ body, cookie, set }) {
    const gate = await requireInvoiceManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const invoice = await getCustomerInvoiceById({ id: body.customer_invoice_id });
    if (!invoice) {
        set.status = 404;
        return { error: "Invoice not found" };
    }

    const rejected = await rejectIfInvoiceFullyPaid({ invoice, set });
    if (rejected) {
        return rejected;
    }

    const id = await createInvoicePayment({
        customer_invoice_id: invoice.id,
        amount: body.amount,
        note: body.note?.trim() || null,
        created_on: body.created_on,
    });

    await maybeAssignHbtSequence({ invoiceId: invoice.id });

    const payment = await getInvoicePaymentById({ id });

    set.status = 201;
    return { message: "Invoice payment created", payment };
}

export async function updateInvoicePayment({ params, body, cookie, set }) {
    const gate = await requireInvoiceManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const existingPayment = await getInvoicePaymentById({ id: params.id });
    if (!existingPayment) {
        set.status = 404;
        return { error: "Invoice payment not found" };
    }

    const invoice = await getCustomerInvoiceById({
        id: existingPayment.customer_invoice_id,
    });
    if (!invoice) {
        set.status = 404;
        return { error: "Invoice not found" };
    }

    const rejected = await rejectIfInvoiceFullyPaid({ invoice, set });
    if (rejected) {
        return rejected;
    }

    await updateInvoicePaymentById({
        id: existingPayment.id,
        amount: body.amount,
        note: body.note?.trim() || null,
        created_on: body.created_on || existingPayment.created_on,
    });

    await maybeAssignHbtSequence({ invoiceId: invoice.id });

    const payment = await getInvoicePaymentById({ id: existingPayment.id });

    set.status = 200;
    return { message: "Invoice payment updated", payment };
}

export async function deleteInvoicePayment({ params, cookie, set }) {
    const gate = await requireInvoiceManager({ cookie, set });
    if (gate.error) {
        return { error: gate.error };
    }

    const existingPayment = await getInvoicePaymentById({ id: params.id });
    if (!existingPayment) {
        set.status = 404;
        return { error: "Invoice payment not found" };
    }

    const invoice = await getCustomerInvoiceById({
        id: existingPayment.customer_invoice_id,
    });
    if (!invoice) {
        set.status = 404;
        return { error: "Invoice not found" };
    }

    const rejected = await rejectIfInvoiceFullyPaid({ invoice, set });
    if (rejected) {
        return rejected;
    }

    await deleteInvoicePaymentById({ id: existingPayment.id });
    set.status = 204;
}
