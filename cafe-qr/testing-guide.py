from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, KeepTogether
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from xml.sax.saxutils import escape
from pathlib import Path

out = Path(__file__).parent / 'Cafe_QR_Testing_Guide.pdf'
navy, accent, cream = colors.HexColor('#423a2b'), colors.HexColor('#bd744a'), colors.HexColor('#f7f5ee')
styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name='TitleCafe', parent=styles['Title'], fontName='Helvetica-Bold', fontSize=25, leading=30, textColor=navy, spaceAfter=13))
styles.add(ParagraphStyle(name='SectionCafe', parent=styles['Heading2'], fontName='Helvetica-Bold', fontSize=14, leading=18, textColor=navy, spaceBefore=16, spaceAfter=7))
styles.add(ParagraphStyle(name='CaseCafe', parent=styles['Heading3'], fontName='Helvetica-Bold', fontSize=10.8, leading=14, textColor=accent, spaceBefore=7, spaceAfter=2))
styles.add(ParagraphStyle(name='BodyCafe', parent=styles['BodyText'], fontName='Helvetica', fontSize=9.2, leading=13.5, spaceAfter=3))
styles.add(ParagraphStyle(name='SmallCafe', parent=styles['BodyText'], fontName='Helvetica', fontSize=8, leading=11))
styles.add(ParagraphStyle(name='FooterCafe', parent=styles['Normal'], fontSize=8, textColor=colors.HexColor('#7b7469'), alignment=TA_CENTER))
P=lambda text,style='BodyCafe': Paragraph(text,styles[style])
story=[P('Cafe QR Ordering App<br/>Testing Guide','TitleCafe'),P('Version 1.0 | 23 December 2026 | Sable Cafe demo'),P('<b>Purpose.</b> Use this guide to check the current website and understand the checks required before a real cafe launch. Mark each result Pass, Fail, or Blocked and record the device, browser and screenshot when it fails.'),P('<b>Important scope.</b> The current app is a local demonstration. Orders, menu, settings and phone numbers are stored in the browser. There is no secure owner login, Supabase database, shared live data across devices, or enforced server-side price and subscription validation yet. Do not enter real customer phone numbers.'),P('Setup','SectionCafe'),P('1. Open a terminal in the cafe-qr folder and run <b>npm install</b>, then <b>npm run dev</b>. Open <b>http://localhost:4180/menu/sable-cafe/3</b> in Chrome. For phone testing, deploy over HTTPS or use a local network setup that permits geolocation.'),P('2. To see the staff view, click <b>Cafe studio</b> or open <b>http://localhost:4180/owner</b>. For a clean run, open an incognito window or clear localStorage keys beginning with <b>sable-</b> in browser developer tools.'),P('3. Use two tabs in the same browser profile for the local order demo. Browser storage events update the other tab. A different phone or browser will not receive orders in this demo.'),P('4. Run <b>npm test</b> for model checks and <b>npm run build</b> for the production build.'),P('Manual test cases','SectionCafe')]

cases=[
('C-01','QR table selection','Open /menu/sable-cafe/3, then /menu/sable-cafe/7.','The header and order show the selected table number. Invalid or missing table falls back to Table 3.'),
('C-02','Category and search','Select Coffee, search latte, then clear search and choose All favourites.','Only matching items appear and the item count updates.'),
('C-03','Vegetarian filter','Turn Veg only on and off.','Non-vegetarian items disappear while the filter is on.'),
('C-04','Stock availability','In Cafe studio > Menu, mark an item Sold out. Return to the menu.','The item says Sold out today and cannot be added.'),
('C-05','Cart and total','Add 2 Signature iced lattes, then remove 1, then remove the last one.','The quantity changes 2 to 1 to 0. Total follows the listed price and the empty bag appears.'),
('C-06','Order note and phone','Add an item. In the bag, enter a note and an invalid phone. Then enter a 10-digit phone.','Invalid phone is rejected. A valid phone permits the demo order. Note appears in Cafe studio.'),
('C-07','Optional offers consent','Place one order with the offers checkbox empty. Place another with it selected.','The checkbox starts unchecked. Only the second order says Offers opted in.'),
('C-08','Successful order','Add an available item and place an order.','Full-screen thank-you shows cafe name, table and order number. The bag is empty.'),
('C-09','Thank-you dimming','After a successful order, wait 10 seconds, tap the screen, then return to menu.','Screen dims after 10 seconds, brightens on tap, and returns to the menu on request.'),
('C-10','Order rate limit','Place an order and quickly attempt another from the same table within 30 seconds.','The second order is rejected with a wait message. Try again after 30 seconds.'),
('L-01','Outside location radius','In Settings, save cafe coordinates and enable location. Place an order from more than the configured radius away.','The order is blocked with an outside-cafe message. Requires HTTPS or localhost and accurate device location.'),
('L-02','Denied location','Enable location check, deny browser permission, then place an order.','Order is placed as Unverified. Staff view asks for table confirmation.'),
('L-03','Location unavailable','Enable location check, then test with browser geolocation unavailable.','Order is Unverified. Browser location coordinates are never stored with the order.'),
('O-01','Staff order flow','Place an order. Open Cafe studio > Orders. Accept, then Mark as served.','Table, items, total and verification state appear. Status changes Received to Preparing to Served.'),
('O-02','Reject order','Place another order and click Reject. Filter All orders and Rejected.','Order is removed from Active and appears as Rejected.'),
('O-03','New order sound','In Cafe studio, click Enable sound, then place an order in another tab of the same browser profile.','A short sound plays in the staff tab. Browser requires the sound button to be clicked first.'),
('O-04','Menu management','Add an item, edit its price and image, mark it Sold out, then return to customer menu.','Saved item and edits appear in the same browser profile. Sold out prevents adding.'),
('O-05','QR download','Choose Table 3 in Table QR, download PNG, then scan it. Repeat for Table 7.','Each QR opens the matching table URL. Use a reachable deployed or LAN URL, not phone-inaccessible localhost.'),
('O-06','Location and phone settings','Set valid coordinates, change radius, toggle location and required phone, then save.','Settings persist after reload in the same browser. Invalid coordinates are rejected.'),
('O-07','Sales and popular item','Place and serve two orders. Open Cafe studio overview.','Sales total includes served orders only. Most loved reflects served item quantities.'),
('A-01','Demo trial expiry','In Settings, start a 7-day trial, then simulate expiry using browser local storage in a disposable test profile.','Orders are blocked after trialEnds. This is browser-only and cannot secure production subscriptions.'),
('P-01','Install and offline shell','Build and serve over HTTPS or localhost. Check browser install option. Disable network after first visit and reload.','App shell opens from cache with an offline notice. Ordering is disabled and existing bag remains.'),
('P-02','Mobile layout','Use Chrome responsive mode at 375px and 768px. Open menu, cart, staff tabs and item editor.','No horizontal overflow, clipped buttons or unreadable text.'),
('E-01','Network failure while ordering','Add items, disconnect network, then click Place my order. Reconnect and retry.','Clear offline message is shown. Bag stays intact until a successful order.'),
]
for code,title,steps,expected in cases:
    story.append(KeepTogether([P(f'{code}  {escape(title)}','CaseCafe'),P('<b>How to test.</b> '+escape(steps)),P('<b>Expected.</b> '+escape(expected)),P('Result  [ ] Pass   [ ] Fail   [ ] Blocked     Notes: ______________________________','SmallCafe')]))

story += [P('Launch-blocking tests requiring a backend','SectionCafe'),P('These checks are part of the SRS but cannot pass against this demo. Connect Supabase and a secure order API before testing them.'),P('<b>B-01 Secure owner login.</b> Sign in as owner, sign out, try invalid credentials, and try to open another cafe. Expect access to only the assigned cafe.'),P('<b>B-02 Cross-device delivery.</b> Place an order from a customer phone and watch an owner tablet on another account. Expect delivery within 5 seconds without a manual refresh.'),P('<b>B-03 Server-side validation.</b> Modify item price, availability, table and total in a forged request. Expect the server to recalculate or reject. Never trust browser storage.'),P('<b>B-04 Server-side location and spam checks.</b> Send forged coordinates and repeated orders. Expect staff verification and per-table rate limits. Browser coordinates can be spoofed, so staff confirmation remains required.'),P('<b>B-05 Multi-cafe separation.</b> Create two cafes with overlapping table numbers. Orders, phone numbers and menu data must remain separate.'),P('<b>B-06 Subscription expiry.</b> Expire a cafe subscription in the database. Confirm all new ordering is blocked on the server while existing orders remain visible to authorized staff.'),P('<b>B-07 Privacy and data retention.</b> Confirm only authorized cafe staff can see phone numbers, offers consent is separate, and customer coordinates are not stored. Review applicable privacy requirements before launch.'),P('Automated test coverage','SectionCafe'),P('The current six Node tests cover location distance, out-of-range detection, sold-out item rejection, current menu pricing, phone validation, offline orders and expired demo trials. Passing these tests does not prove real-time delivery, secure access, mobile layout or third-party payment behaviour.'),P('Test record','SectionCafe'),P('Tester: ____________________    Date: ____________________    Device / browser: ____________________'),P('Build commit: ____________________    Environment / URL: ____________________'),P('Total passed: ______    Failed: ______    Blocked: ______    Re-test date: ____________________')]

def footer(canvas, doc):
    canvas.setStrokeColor(colors.HexColor('#ded6c9'))
    canvas.line(18*mm, 17*mm, 192*mm, 17*mm)
    canvas.setFont('Helvetica',8)
    canvas.setFillColor(colors.HexColor('#7b7469'))
    canvas.drawString(18*mm, 12*mm, 'SABLE CAFE  /  TESTING GUIDE')
    canvas.drawRightString(192*mm, 12*mm, f'Page {doc.page}')

SimpleDocTemplate(str(out),pagesize=A4,rightMargin=18*mm,leftMargin=18*mm,topMargin=18*mm,bottomMargin=23*mm,title='Cafe QR Ordering App Testing Guide',author='GenLearning').build(story,onFirstPage=footer,onLaterPages=footer)
print(out)


