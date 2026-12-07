function escapeEmailText(value:string):string{return value.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/\x27/g,"&#39;");}

export function getEmailWrapper(title:string,content:string):string{
 const safeTitle=escapeEmailText(title);
 return '<!doctype html>' + '<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>'+safeTitle+' | Zain Serenity</title>' +
 '<style>body{margin:0;padding:28px 12px;background:#f3f4f9;font-family:Arial,Helvetica,sans-serif;color:#171a35;-webkit-text-size-adjust:100%}table{border-collapse:collapse}a{color:#5558cf;text-decoration:none}.email-wrapper{max-width:620px;margin:0 auto;background:#fff;border:1px solid #e6e8f2;border-radius:22px;overflow:hidden}.email-header{padding:30px 34px;background:#11152e;background-image:linear-gradient(120deg,#11152e,#292e58);color:#fff}.email-header h1{margin:22px 0 0;color:#fff;font-family:Georgia,serif;font-size:30px;line-height:1.2;font-weight:500}.email-body{padding:34px;background:#fff;color:#394057;font-size:15px;line-height:1.75}.email-body h2{color:#171a35;font-size:22px}.email-body p{margin:0 0 20px}.email-button{display:inline-block;background:#5558cf;color:#fff!important;padding:13px 24px;border-radius:999px;font-weight:700}.email-button-outline{display:inline-block;border:1px solid #5558cf;color:#5558cf!important;padding:12px 22px;border-radius:999px;font-weight:700}.highlight-box{padding:16px 18px;background:#f3f4ff;border-left:3px solid #6668e8;border-radius:0 12px 12px 0}.divider{height:1px;background:#e6e8f2;margin:26px 0}.email-footer{padding:22px 34px;background:#f7f8fc;border-top:1px solid #e8eaf2;color:#737b91;font-size:11px;line-height:1.7;text-align:left}@media(max-width:480px){body{padding:0!important}.email-wrapper{border-radius:0!important}.email-header,.email-body,.email-footer{padding:24px 20px!important}.email-header h1{font-size:26px!important}}</style></head><body>' +
 '<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center"><table role="presentation" class="email-wrapper" width="100%" cellspacing="0" cellpadding="0"><tr><td class="email-header"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="font-size:18px;font-weight:700;letter-spacing:-.3px">ZAIN SERENITY</td><td align="right" style="font-size:10px;letter-spacing:1.5px;text-transform:uppercase;color:#c4c5ff">Hospitality, thoughtfully connected</td></tr></table><h1>'+safeTitle+'</h1></td></tr><tr><td class="email-body">'+content+'</td></tr>' +
 '<tr><td class="email-footer"><p style="margin:0 0 8px;color:#343b58;font-weight:700">Zain Serenity</p><p style="margin:0 0 8px">A more thoughtful way to discover stays and manage hospitality.</p><p style="margin:0"><a href="'+baseUrl+'">Visit the platform</a> &nbsp;·&nbsp; <a href="mailto:hello.ceylivo@gmail.com">Contact support</a></p><p style="margin:14px 0 0;color:#9299aa">This is an automated service message. Never share passwords, verification codes or payment details by email.</p></td></tr></table><p style="margin:14px 0 0;color:#a0a6b4;font-size:10px">© '+new Date().getFullYear()+' Zain Serenity · Ceylivo Studio</p></td></tr></table></body></html>';
}
export function styledButton(href: string, text: string): string {
  return `<a href="${href}" class="email-button">${text}</a>`;
}

export function styledOutlineButton(href: string, text: string): string {
  return `<a href="${href}" class="email-button-outline">${text}</a>`;
}

export function styledHighlightBox(text: string): string {
  return `<div class="highlight-box"><p>${text}</p></div>`;
}

export function styledDivider(): string {
  return `<div class="divider"></div>`;
}

// ✅ Welcome email for newly created/verified accounts
export function welcomeNewAccountEmail(name: string, loginUrl: string) {
  return getEmailWrapper(
    "Your Account is Ready!",
    `
      <p>Hi ${escapeEmailText(name)},</p>
      <p>Thank you for joining <strong>Zain Serenity</strong>. Your account is ready. Discover independent places to stay, keep track of your reservations, or create a property workspace to manage rooms, guests and daily hospitality.</p>
      ${styledHighlightBox("Your next step is ready — explore stays or open your hospitality workspace.")}
      ${styledButton(loginUrl, "Go to Your Account")}
      ${styledDivider()}
      <p style="font-size:14px; color:#64748b;">If you have any questions, feel free to reach out to our support team.</p>
    `
  );
}

// ✅ Welcome back email for returning logins
export function welcomeBackEmail(name: string, loginUrl: string) {
  return getEmailWrapper(
    "Welcome Back!",
    `
      <p>Hi ${escapeEmailText(name)},</p>
      <p>We noticed a new sign-in to your <strong>Zain Serenity</strong> account. If this was you, you're all set — enjoy discovering stays and managing your hospitality workspace.</p>
      ${styledHighlightBox("Glad to have you back!")}
      ${styledButton(loginUrl, "View My Bookings")}
      ${styledDivider()}
      <p style="font-size:14px; color:#64748b;">If this wasn't you, please reset your password immediately or contact our support.</p>
    `
  );
}
export function verificationEmail(name: string, verifyUrl: string): string {
  const safeName = escapeEmailText(name);
  const safeVerifyUrl = escapeEmailText(verifyUrl);
  return getEmailWrapper(
    "Verify your email address",
    `<p>Hi ${safeName},</p>
      <p>Please verify your Zain Serenity account using the button below.</p>
      <p style="font-size:15px;color:#64748b">This link expires in <strong>1 hour</strong>.</p>
      ${styledButton(safeVerifyUrl, "Verify your email")}
      ${styledDivider()}
      <p style="font-size:14px;color:#64748b">If the button does not work, copy this link:<br><a href="${safeVerifyUrl}" style="word-break:break-all">${safeVerifyUrl}</a></p>`,
  );
}
