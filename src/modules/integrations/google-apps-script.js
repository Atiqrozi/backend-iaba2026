/**
 * Attach this handler to the Google Sheets response spreadsheet and create an
 * installable "From spreadsheet" / "On form submit" trigger.
 */
function onFormSubmit(e) {
  if (!e || !e.range || !e.source || !e.namedValues) {
    throw new Error("Invalid form-submit event. Do not run manually.");
  }

  const properties = PropertiesService.getScriptProperties();
  const webhookUrl = properties.getProperty("BACKEND_WEBHOOK_URL");
  const webhookSecret = properties.getProperty("GOOGLE_WEBHOOK_SECRET");
  if (!webhookUrl || !webhookSecret) {
    throw new Error("Missing webhook Script Properties.");
  }

  const values = e.namedValues;
  const normalizedValues = Object.fromEntries(
    Object.entries(values).map(([title, answers]) => [title.trim().toLowerCase(), answers])
  );
  const getAnswer = (...titles) => {
    for (const title of titles) {
      const answers = normalizedValues[title.trim().toLowerCase()];
      if (answers && answers.length) return String(answers[0]).trim();
    }
    return "";
  };
  const payload = {
    source: "GOOGLE_FORM",
    spreadsheetId: e.source.getId(),
    sheetName: e.range.getSheet().getName(),
    rowNumber: e.range.getRow(),
    timestamp: new Date().toISOString(),
    guest: {
      fullName: getAnswer("Nama lengkap (beserta gelar)", "Nama Lengkap"),
      email: getAnswer("Alamat email", "Email"),
      phoneNumber: getAnswer("Nomor WhatsApp", "Nomor Telepon"),
      institution: getAnswer("Instansi / perusahaan dan jabatan", "Instansi"),
      position: getAnswer("Jabatan")
    }
  };
  if (!payload.guest.fullName || !payload.guest.email) {
    throw new Error("Required guest name or email is missing.");
  }

  const response = UrlFetchApp.fetch(webhookUrl, {
    method: "post",
    contentType: "application/json",
    headers: { "x-webhook-secret": webhookSecret },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  const statusCode = response.getResponseCode();
  if (statusCode < 200 || statusCode >= 300) {
    throw new Error("Webhook failed with HTTP " + statusCode + ": " + response.getContentText());
  }
}
