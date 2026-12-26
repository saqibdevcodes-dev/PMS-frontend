# Possession letter

Open **Dashboard → Possession letter** (`/forms/possession`). The fillable slip follows the supplied possession application document receiving slip: project letterhead, date and application number, member details, reference and plot numbers, cheque/pay order/demand draft number, optional attorney details, CRO ID and office name.

Select **YES** for attorney involvement to enter attorney details. Selecting **NO** excludes those details from the screen and print, while retaining entries until leaving the page. Fields start blank except the local date and time. Project settings control the name and logo on the letterhead. The scanned sample's customer information, stamp and scanner watermark are not copied.

Prints on one A4 landscape page with section borders and without input highlights or underlines. Disable browser print headers and footers. The preview scrolls horizontally on small screens. Access requires `bookings.read` or `documents.manage` and access to the selected project.

Choose **Save and print** to store an encrypted copy of the entered fields in the project’s letter history before the print dialog opens. Staff with `documents.manage` can reopen the form in **Notices & letter history**. Printing the reopened form saves another copy with the current branding settings. Cancelling the print dialog keeps the saved record. Unsaved changes are cleared when you leave. Printing does not submit an application or update possession, booking or financial records.
