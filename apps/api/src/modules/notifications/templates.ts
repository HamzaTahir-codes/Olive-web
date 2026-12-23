import type { EmailTemplate } from '../../lib/queues';

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const money = (cents: unknown) => `$${(Number(cents ?? 0) / 100).toFixed(2)}`;

function layout(title: string, body: string, cta?: { url: unknown; label: string }) {
  const button = cta
    ? `<p style="margin:24px 0"><a href="${esc(cta.url)}" style="background:#556b2f;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none">${esc(cta.label)}</a></p>`
    : '';
  return `<!doctype html><html><body style="font-family:Georgia,serif;background:#f7f5ee;padding:24px;color:#2f3a1f">
<div style="max-width:560px;margin:auto;background:#fff;border-radius:8px;padding:32px">
<h1 style="font-size:22px;color:#556b2f;margin-top:0">${esc(title)}</h1>${body}${button}
<p style="font-size:12px;color:#888;margin-top:32px">Olivia Market — the marketplace for olives, oil &amp; olive craft.</p>
</div></body></html>`;
}

type Item = { title: string; quantity: number; priceCents?: number };
const itemsHtml = (items: unknown) =>
  `<ul>${((items as Item[]) ?? [])
    .map((i) => `<li>${esc(i.quantity)} × ${esc(i.title)}${i.priceCents != null ? ` — ${money(i.priceCents)}` : ''}</li>`)
    .join('')}</ul>`;
const itemsText = (items: unknown) => ((items as Item[]) ?? []).map((i) => `- ${i.quantity} x ${i.title}`).join('\n');

export function renderEmail(template: EmailTemplate, d: Record<string, any>): RenderedEmail {
  switch (template) {
    case 'welcome':
      return {
        subject: 'Welcome to Olivia Market',
        html: layout(`Welcome, ${d.name}!`, '<p>Discover small-batch olives and oils from growers around the Mediterranean.</p>'),
        text: `Welcome, ${d.name}! Discover small-batch olives and oils on Olivia Market.`,
      };
    case 'verify-email':
      return {
        subject: 'Verify your email',
        html: layout('Confirm your email', `<p>Hi ${esc(d.name)}, please confirm your email address.</p>`, { url: d.url, label: 'Verify email' }),
        text: `Hi ${d.name}, verify your email: ${d.url}`,
      };
    case 'reset-password':
      return {
        subject: 'Reset your password',
        html: layout('Password reset', `<p>Hi ${esc(d.name)}, this link is valid for one hour. If you didn't request it, ignore this email.</p>`, {
          url: d.url,
          label: 'Choose a new password',
        }),
        text: `Reset your password (valid 1 hour): ${d.url}`,
      };
    case 'order-confirmation':
      return {
        subject: `Order ${d.orderNumber} confirmed`,
        html: layout(`Thanks for your order, ${d.name}!`, `<p>Order <b>${esc(d.orderNumber)}</b> — total ${money(d.totalCents)}</p>${itemsHtml(d.items)}`, {
          url: d.url,
          label: 'View order',
        }),
        text: `Order ${d.orderNumber} confirmed. Total ${money(d.totalCents)}\n${itemsText(d.items)}\n${d.url}`,
      };
    case 'vendor-new-order':
      return {
        subject: `New order ${d.orderNumber}`,
        html: layout(`New order for ${d.vendorName}`, `<p>Order <b>${esc(d.orderNumber)}</b> — your payout ${money(d.payoutCents)}</p>${itemsHtml(d.items)}`, {
          url: d.url,
          label: 'Fulfil order',
        }),
        text: `New order ${d.orderNumber}\n${itemsText(d.items)}\n${d.url}`,
      };
    case 'vendor-approved':
      return {
        subject: `${d.vendorName} is approved`,
        html: layout('Your store is live!', `<p>Hi ${esc(d.name)}, <b>${esc(d.vendorName)}</b> has been approved. You can now publish products.</p>`, {
          url: d.url,
          label: 'Open vendor portal',
        }),
        text: `${d.vendorName} has been approved: ${d.url}`,
      };
    case 'order-shipped':
      return {
        subject: `Order ${d.orderNumber} has shipped`,
        html: layout('On its way!', `<p>${esc(d.vendorName)} shipped part of order <b>${esc(d.orderNumber)}</b>.</p>${
          d.trackingNumber ? `<p>Tracking: ${esc(d.carrier ?? '')} ${esc(d.trackingNumber)}</p>` : ''
        }`, { url: d.url, label: 'Track order' }),
        text: `Order ${d.orderNumber} shipped by ${d.vendorName}. ${d.trackingNumber ? `Tracking: ${d.carrier ?? ''} ${d.trackingNumber}` : ''}`,
      };
  }
}
