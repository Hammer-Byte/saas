export function isInvoiceFullyPaid({ total, gst, paid_total }) {
    const grandTotal = Number(total || 0) + Number(gst || 0);
    return grandTotal > 0 && Math.round(Number(paid_total || 0) * 100) >= Math.round(grandTotal * 100);
}

/**
 * Invoices eligible for adding task charges: not fully paid.
 * Partial payments remain open.
 */
export function isInvoiceOpenForTaskAdd(invoice) {
    return invoice != null && !isInvoiceFullyPaid(invoice);
}
