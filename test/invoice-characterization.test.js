var test = require('node:test');
var assert = require('node:assert/strict');

var invoice = require('../lib/invoice');
var pricing = require('../lib/pricing');
var reports = require('../lib/reports');

test('invoice figures match the billed totals for HSN GST and a coupon', function () {
  var items = [{ id: 10, name: 'Dal', hsn: '0713', price: 1000, qty: 1 }];
  var billed = pricing.computeTotals(items, 'WELCOME');
  var printed = invoice.computeInvoiceFigures({ items: items, coupon: 'WELCOME' });

  assert.deepEqual({
    subtotal: printed.subtotal,
    discount: printed.discount,
    tax: printed.tax,
    cgst: printed.cgst,
    sgst: printed.sgst,
    total: printed.total
  }, {
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    cgst: billed.cgst,
    sgst: billed.sgst,
    total: billed.total
  });
});

test('invoice uses the HSN slab applied to the billed order', function () {
  var items = [{ id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 1000, qty: 1 }];
  var billed = pricing.computeTotals(items, '');
  var printed = invoice.computeInvoiceFigures({ items: items, coupon: '' });

  assert.deepEqual(billed, {
    subtotal: 1000,
    discount: 0,
    taxable: 1000,
    tax: 50,
    cgst: 25,
    sgst: 25,
    total: 1050,
    lines: [{
      id: 1,
      name: 'Rice',
      hsn: '1006',
      gstPercent: 5,
      gross: 1000,
      discount: 0,
      taxable: 1000,
      tax: 50,
      net: 1050
    }]
  });
  assert.equal(printed.tax, 50);
  assert.equal(printed.cgst, 25);
  assert.equal(printed.sgst, 25);
  assert.equal(printed.total, 1050);
  assert.equal(printed.rows[0].gstPercent, 5);
});

test('invoice honours an explicit decimal GST rate', function () {
  var items = [{ id: 2, name: 'Ghee', gstRate: 0.05, price: 100, qty: 1 }];
  var billed = pricing.computeTotals(items, '');
  var printed = invoice.computeInvoiceFigures({ items: items, coupon: '' });

  assert.equal(billed.tax, 5);
  assert.equal(billed.total, 105);
  assert.equal(printed.rows[0].gstPercent, 5);
  assert.equal(printed.rows[0].lineTax, 5);
  assert.equal(printed.tax, 5);
  assert.equal(printed.total, 105);
});

test('invoice applies coupon discounts before GST like billing does', function () {
  var items = [{ id: 3, name: 'Dal', hsn: '0713', price: 1000, qty: 1 }];
  var billed = pricing.computeTotals(items, 'WELCOME');
  var printed = invoice.computeInvoiceFigures({ items: items, coupon: 'WELCOME' });

  assert.deepEqual({
    discount: billed.discount,
    tax: billed.tax,
    total: billed.total
  }, {
    discount: 50,
    tax: 47.5,
    total: 997.5
  });
  assert.deepEqual({
    discount: printed.discount,
    tax: printed.tax,
    total: printed.total
  }, {
    discount: 50,
    tax: 47.5,
    total: 997.5
  });
});

test('GST reconciliation reports matching in-memory order and invoice figures', function () {
  var items = [{ id: 4, name: 'Rice', hsn: '1006', price: 1000, qty: 1 }];
  var billed = pricing.computeTotals(items, '');
  var db = {
    orders: [{
      id: 41,
      date: '2026-11-29',
      customer: 'Walk-in',
      coupon: '',
      status: 'completed',
      items: items,
      subtotal: billed.subtotal,
      discount: billed.discount,
      tax: billed.tax,
      total: billed.total
    }]
  };

  assert.deepEqual(reports.getGstReconciliation(db), {
    totalChecked: 1,
    mismatchCount: 0,
    totalDelta: 0,
    rows: [{
      orderId: 41,
      date: '2026-11-29',
      customer: 'Walk-in',
      coupon: '',
      ledgerSubtotal: 1000,
      ledgerDiscount: 0,
      ledgerTax: 50,
      ledgerTotal: 1050,
      invoiceDiscount: 0,
      invoiceTax: 50,
      invoiceTotal: 1050,
      delta: 0,
      matched: true
    }]
  });
});
