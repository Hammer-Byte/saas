/**
 * Invoices eligible for adding task charges: not locked (hbt_sequence) and not fully paid.
 * Partial payments remain open.
 */
export function isInvoiceOpenForTaskAdd(invoice) {
    if (invoice == null) {
        return false;
    }
    if (invoice.hbt_sequence != null) {
        return false;
    }
    const grandTotal = Number(invoice.total) + Number(invoice.gst);
    const paidTotal = Number(invoice.paid_total || 0);
    if (grandTotal > 0 && paidTotal >= grandTotal) {
        return false;
    }
    return true;
}
