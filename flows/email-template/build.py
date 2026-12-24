#!/usr/bin/env python3
"""Avenue member e-mail template (developer, 8 Dec 2026): one fixed header, one fixed footer and one fixed body layout.
Only the heading and the message inside change per e-mail. The mails below are the developer's approved wording (8 Dec 2026; 22 checkin-trash
from the 8 Dec client review meeting):
do not change a member-visible word here without the developer's OK.

Writes
  template.html  the frame with {{HEADING}} / {{CONTENT}} / {{PREHEADER}} slots;
  preview.html   every mail with sample values, at desktop and phone width (exactly what the flows send: text wordmark);
  flows/NN-slug.txt  paste-ready Power Automate Compose input per mail (expressions in place of the sample values) with the target flow,
                 send action, To/BCC/Subject and the paste steps on top. Anything not known from the repo is marked <<CHECK: ...>>.

E-mail rules: tables and inline styles only (Outlook ignores <style> and flexbox), 600px wide, web-safe fallbacks for Fraunces and Manrope.
Logo: LOGO_URL set (a public https PNG; SVG is blocked by Gmail and Outlook) -> image; empty -> the text wordmark. No public host exists
for the PNG yet (UNKNOWN, 8 Dec 2026), so every flow uses the wordmark.
Run: python3 flows/email-template/build.py
"""
import html, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
INK, TEAL, MUTED, LINE, PAGE = '#14262e', '#0f4c5c', '#5b6370', '#e6ebee', '#f2f4f5'
ROSE = '#b76e79'      # the wordmark's own colour, sampled from flavors-logo.png (183,110,121)
HEAD_FONT = "Fraunces, Georgia, 'Times New Roman', serif"
BODY_FONT = "Manrope, 'Segoe UI', Helvetica, Arial, sans-serif"
PORTAL = 'https://bstreethq.sharepoint.com/sites/Avenue/SitePages/Member-portal.aspx'
LOGO_URL = ''         # public https PNG of flavors-logo.png; empty = text wordmark
AVENUE_LOGO_URL = '' # public https PNG of the Avenue logo for the footer (Q-EM2: no host yet); empty = text wordmark "Avenue"
GUTTER = 32          # one left edge and one gutter for every block (mail clients ignore media queries)
LEFT = 'text-align:left;'

# ---- Blocks the message is built from (the only parts that vary) ----
def p(text):
    return f'<p style="margin:0 0 16px;font-family:{BODY_FONT};font-size:16px;line-height:24px;color:{INK};">{text}</p>'

def sub(title):
    return f'<p style="margin:24px 0 8px;font-family:{BODY_FONT};font-size:16px;line-height:24px;font-weight:700;color:{INK};">{title}</p>'

def bullets(items):
    lis = ''.join(f'<li style="margin:0 0 8px;font-family:{BODY_FONT};font-size:16px;line-height:24px;color:{INK};">{i}</li>' for i in items)
    return f'<ul style="margin:0 0 16px;padding:0 0 0 20px;">{lis}</ul>'

def facts(rows):
    """Labels over values, split by the hairline: the reservation at a glance."""
    cells = ''.join(
        f'<tr><td style="padding:12px 0;border-top:1px solid {LINE};">'
        f'<div style="font-family:{BODY_FONT};font-size:13px;line-height:20px;color:{MUTED};">{k}</div>'
        f'<div style="font-family:{BODY_FONT};font-size:16px;line-height:24px;font-weight:600;color:{INK};">{v}</div></td></tr>'
        for k, v in rows)
    return f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;border-bottom:1px solid {LINE};">{cells}</table>'

def button(label, href):
    """A 44px pill that also renders in Outlook (the table cell carries the colour)."""
    return (f'<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;"><tr>'
            f'<td align="left" bgcolor="{TEAL}" style="border-radius:999px;">'
            f'<a href="{href}" style="display:inline-block;padding:12px 28px;font-family:{BODY_FONT};font-size:15px;line-height:20px;'
            f'font-weight:600;color:#ffffff;text-decoration:none;border-radius:999px;">{label}</a></td></tr></table>')

def notice(text):
    """A rule the member must not miss (fines, access codes): a left rule, no box."""
    return (f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;"><tr>'
            f'<td style="border-left:3px solid #8a5a00;padding:4px 0 4px 16px;font-family:{BODY_FONT};font-size:16px;line-height:24px;color:{INK};">{text}</td></tr></table>')

CLIENT = 'Flavors Culinary Hub | Hyattsville'   # always the full client name (client, 24 Dec 2026)
TRASH_ROOM = 'Remove all trash to the Trash Room next to Carolina Kitchen.'
NO_DUMPING = 'Dumping in the loading dock trash room is not permitted. Violations carry a $250 fine, which is passed on to the member.'

# ---- The fixed frame ----
def logo(src):
    """The PNG when it has a public https home; otherwise the logo's own words as text, about the PNG's 220px weight."""
    if src:
        return f'<img src="{src}" width="220" alt="Flavors Culinary Hub, Hyattsville" style="display:block;width:220px;max-width:70%;height:auto;border:0;">'
    return (f'<div style="font-family:{HEAD_FONT};font-size:22px;line-height:28px;font-variant:small-caps;letter-spacing:1px;color:{ROSE};">Flavors Culinary Hub</div>'
            f'<div style="padding-top:6px;font-family:{BODY_FONT};font-size:11px;line-height:16px;font-weight:600;letter-spacing:6px;color:#000000;">HYATTSVILLE</div>')

def avenue_mark(src):
    """Footer: the Avenue logo linked to the portal (8 Dec meeting); without a public PNG, the word "Avenue" as a wordmark."""
    inner = (f'<img src="{src}" height="20" alt="Avenue" style="display:inline-block;height:20px;width:auto;border:0;vertical-align:middle;">' if src else
             f'<span style="font-family:{HEAD_FONT};font-size:18px;line-height:20px;font-weight:600;color:#ffffff;">Avenue</span>')
    return f'<a href="{PORTAL}" style="color:#ffffff;text-decoration:none;">{inner}</a>'

def frame(heading, content, logo_src, preheader='', avenue_src=AVENUE_LOGO_URL):
    return f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>{heading}</title></head>
<body style="margin:0;padding:0;background:{PAGE};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">{preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:{PAGE};"><tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:16px;{LEFT}">
  <!-- HEADER (fixed) -->
  <tr><td align="left" style="{LEFT}padding:32px {GUTTER}px 24px;border-bottom:1px solid {LINE};">
    <a href="{PORTAL}" style="text-decoration:none;">{logo(logo_src)}</a>
  </td></tr>
  <!-- HEADING (changes per e-mail) -->
  <tr><td align="left" style="{LEFT}padding:32px {GUTTER}px 8px;">
    <h1 style="margin:0;{LEFT}font-family:{HEAD_FONT};font-size:28px;line-height:36px;font-weight:600;color:{INK};">{heading}</h1>
  </td></tr>
  <!-- MESSAGE (changes per e-mail, built only from the blocks in build.py) -->
  <tr><td align="left" style="{LEFT}padding:16px {GUTTER}px 40px;height:160px;vertical-align:top;">{content}</td></tr>
  <!-- FOOTER (fixed) -->
  <tr><td align="left" style="{LEFT}background:{INK};border-radius:0 0 16px 16px;padding:16px {GUTTER}px;font-family:{BODY_FONT};font-size:13px;line-height:20px;color:#b8c4c9;">
    {avenue_mark(avenue_src)}&nbsp;&nbsp;<span style="color:#5f7680;">|</span>&nbsp;&nbsp;&copy; B Street HQ
  </td></tr>
</table>
</td></tr></table>
</body></html>'''

# ---- The approved mails. `v` holds the values that differ per reservation; SAMPLE is the approved preview. ----
SAMPLE = dict(when='Wednesday, December 9, 10:00 AM – 2:00 PM (Eastern time)', where='Cook Station', view=PORTAL, extend=PORTAL, checkout=PORTAL,
              checkin=PORTAL, cleanup='30', soon='30', start='10:00 AM', left='3 hours', doc='County food permit', stage='expires in 14 days',
              new_end='3:00 PM', old_end='2:00 PM', note='The second fryer is shared from 12:00 PM.', member='Member business name', grace='15',
              kind='Check-In', head='Message from ' + CLIENT, trashcode='[Trash Room code from the facility settings]', trashline=p('Trash Room Access Code: [from the staff-only list]'), storage=PORTAL, pre_staff='Staff-written message.',
              msg=p('[Staff write the heading and this message in the staff console. The header, layout and footer stay the same.]')
              + p('Example: The kitchen will close at 4:00 PM on Friday, December 12, for equipment maintenance. Reservations that day are not affected before 4:00 PM.'))

MAILS = [   # (key, mail(v) -> (heading, preheader, message))
    # reminder, cleanup, ending and access carry the client's own text (5 Dec 2026, repeated in the review comment of 24 Dec 2026).
    ('reminder', lambda v: ('Upcoming Reservation Reminder', 'Your upcoming reservation is scheduled for tomorrow.',
     p('Your upcoming reservation is scheduled for tomorrow.')
     + facts([('When', v['when']), ('Where', v['where'])])
     + sub('Reservation Management')
     + p("Please review your reservation details and ensure you have reserved sufficient time to complete your production activities. Arrive on time and adhere to your scheduled reservation period to avoid interfering with another member's reservation.")
     + button('View My Reservation', v['view'])
     + sub('Storage Requirements')
     + p('If you plan to deliver or bring food, ingredients, products or supplies to the facility before your scheduled reservation date, you must have an active paid storage allocation.')
     + p('Complimentary overnight storage is limited to a single overnight period immediately following your reservation, subject to availability. It does not cover advance deliveries or extended storage.')
     + p('Daily, weekly and monthly cold, freezer and dry storage options are available through Avenue.')
     + button('Purchase Additional Storage', v['storage'])
     + p('Thank you for helping us maintain an organized, equitable and professionally managed facility.'))),
    ('cleanup', lambda v: ('Cleanup &amp; Required Checkout', f"Your reserved production time has ended. Your complimentary {v['cleanup']}-minute cleanup period has begun.",
     p(f"Your reserved production time has ended. Your complimentary {v['cleanup']}-minute cleanup period has begun.")
     + p('Before your authorized access period expires, please:')
     + bullets(['Clean and sanitize all equipment and work surfaces used.', 'Restore your assigned workspace for the next member.',
                'Remove all trash and dispose of it in the designated Trash Room next to Carolina Kitchen.', 'Complete your required checkout through Avenue.'])
     + sub('Trash Disposal Requirements')
     + v['trashline']
     + notice(f'NO DUMPING is permitted inside the loading dock trash room at {CLIENT}. Violations will result in a $250 fine assessed by the University Town Center Condominium Association. These fees will be passed to the Member for any infraction.')
     + p(f'All trash must be disposed of in the designated Trash Room next to Carolina Kitchen. Please ask a {CLIENT} Team Member for assistance if needed.')
     + button('Complete My Checkout', v['checkout']))),
    ('approved', lambda v: ('Reservation Approved', 'Your reservation has been approved.',
     p('Your reservation has been approved. You can view, change or cancel it at any time in Avenue.')
     + facts([('When', v['when']), ('Where', v['where'])])
     + v.get('decnote', '')
     + button('View Reservation', v['view']))),
    ('document', lambda v: ('Document Expiring Soon', f"Your {v['doc']} {v['stage']}.",
     p(f"Your {v['doc']} on file {v['stage']}. Please upload the renewed document in Avenue before it expires to keep your file up to date.")
     + button('Upload Document', PORTAL))),
    ('starts', lambda v: (f"Reservation Starts at {v['start']}", f"Your reservation starts in {v['left']}.",
     p(f"Your reservation starts in {v['left']}. Please arrive on time so your session runs as scheduled.")
     + facts([('When', v['when']), ('Where', v['where'])])
     + button('View Reservation', v['view']))),
    ('ending', lambda v: ('Reservation Ending Soon', f"Your reserved production time ends in {v['soon']} minutes.",
     p(f"Your reserved production time ends in {v['soon']} minutes. Please plan to conclude production on time. If additional time is needed, request a reservation extension through Avenue.")
     + button('Request Extension', v['extend']))),
    ('access', lambda v: ('Access Period Ending', 'Your authorized facility access period ends in 5 minutes.',
     p('Your authorized facility access period ends in 5 minutes. Please ensure your assigned workspace is clean and ready for the next member.'))),
    ('checkin-reminder', lambda v: ('Check-In Reminder', 'Please complete your Check-In.',
     p(f"Your reservation started at {v['start']}, and we have not yet received your Check-In. Please complete it in Avenue before you begin.")
     + button('Complete Check-In', v['checkin']))),
    ('checkin-missing', lambda v: ('Check-In Not Received', 'We have not received your Check-In.',
     p('We have not received your Check-In for today\'s reservation. Please complete it now so ' + CLIENT + ' staff can see that you are on site.')
     + button('Complete Check-In', v['checkin']))),
    ('checkout-missing', lambda v: ('Check-Out Not Received', 'We have not received your Check-Out.',
     p('Your reservation has ended, and we have not received your Check-Out. Please complete it now so the space can be released for the next member.')
     + button('Complete Checkout', v['checkout']))),
    ('checklist-flagged', lambda v: ('Checklist Flagged', 'An item on your checklist needs attention.',
     p(f"One or more items on your {v['kind']} were answered No or Fail. Please sign in to Avenue to review the details.")
     + button('View Checklist', v['view']))),
    ('declined', lambda v: ('Reservation Not Approved', 'Your reservation request was not approved.',
     p('We are unable to approve your reservation request for the time below. Please choose another time in Avenue.')
     + facts([('When', v['when']), ('Where', v['where'])])
     + v.get('decnote', '')
     + button('Make a Reservation', PORTAL))),
    ('cancelled', lambda v: ('Reservation Cancelled', 'Your reservation has been cancelled.',
     p('Your reservation below has been cancelled. If you did not expect this, please message ' + CLIENT + ' through Avenue.')
     + facts([('When', v['when']), ('Where', v['where'])])
     + v.get('decnote', ''))),
    ('extension-approved', lambda v: ('Extra Time Approved', f"Your reservation now ends at {v['new_end']}.",
     p(f"Your extension request has been approved. Your reservation now ends at {v['new_end']}.")
     + button('View Reservation', v['view']))),
    ('extension-declined', lambda v: ('Extra Time Not Approved', 'Your extension request was not approved.',
     p(f"We are unable to approve your extension request. Your reservation still ends at {v['old_end']}, so please plan to finish on time."))),
    ('overlap', lambda v: ('Another Reservation Overlaps Yours', 'Another member has a reservation at the same time.',
     p('Another member has a reservation that overlaps with yours. Please see the note from ' + CLIENT + ' below.')
     + facts([('Note from ' + CLIENT, v['note'])])
     + button('View Reservation', v['view']))),
    ('staff-new-request', lambda v: ('New Reservation Request', 'A reservation request is waiting for approval.',
     p('A new reservation request is waiting for your approval. Please review it in the staff console.')
     + facts([('Member', v['member']), ('When', v['when']), ('Where', v['where'])])
     + button('Review Request', PORTAL))),
    ('staff-failed-checklist', lambda v: (f"Failed {v['kind']} Checklist", f"A {v['kind']} was sent with a No or Fail answer.",
     p(f"A member has sent a {v['kind']} with one or more No or Fail answers. Please review it in the staff console."))),
    ('staff-checkout-overdue', lambda v: ('Check-Out Overdue', 'A Check-Out has not been received.',
     p(f"A member has not sent their Check-Out {v['grace']} minutes after their reservation ended. Please follow up in the staff console."))),
    ('notice', lambda v: ('New Notice', CLIENT + ' has posted a new notice.',
     p(CLIENT + ' has posted a new notice for members. Please sign in to Avenue to read it.')
     + button('Read Notice', PORTAL))),
    ('staff-message', lambda v: (v['head'], v['pre_staff'], v['msg'] + button('Open Avenue', PORTAL))),
    ('checkin-trash', lambda v: ('Trash Room Access', 'Your Check-In has been received.',
     p('Your Check-In has been received.')
     + facts([('Trash Room access code', v['trashcode'])])
     + p(TRASH_ROOM)
     + notice(NO_DUMPING))),
]

# ---- Power Automate values per flow (the live expressions, flows/expressions.md and docs/FLOWS_PART2_SPEC.md) ----
def X(e): return '@{' + e + '}'
def east(x, fmt): return X(f"convertFromUtc({x}, 'Eastern Standard Time', '{fmt}')")
def esc(x): return f"replace(replace(replace({x}, '&', '&amp;'), '<', '&lt;'), '>', '&gt;')"

def row(loop=None):
    """Reads a reservation column: from an Apply to each item, or from the trigger."""
    f = (lambda c: f"items('{loop}')?['{c}']") if loop else (lambda c: f"triggerOutputs()?['body/{c}']")
    ch = (lambda c: f"items('{loop}')?['{c}']?['Value']") if loop else (lambda c: f"triggerOutputs()?['body/{c}/Value']")
    return f, ch

def res(loop=None, portal=PORTAL):
    """Values every reservation mail shares: when, where and the deep links (portal readDeepLink: ?reservation=<BookingId>&action=...)."""
    f, ch = row(loop)
    link = portal + '?reservation=' + X(f"encodeUriComponent({f('BookingId')})")
    return dict(SAMPLE, when=east(f('StartUtc'), 'dddd, MMMM d, h:mm tt') + ' – ' + east(f('EndUtc'), 'h:mm tt') + ' (Eastern time)',
                where=X(f"coalesce({ch('ReservationType')}, {ch('Space')})"), view=link, extend=link + '&action=extend',
                checkout=link + '&action=checkout', checkin=link + '&action=checkin', start=east(f('StartUtc'), 'h:mm tt'))

P_OUT = X("outputs('Portal')")
N1 = 'Avenue - Reservation alerts (8157f810-efc5-4423-92e4-960675512b0c)'
N2 = 'Avenue - Check-in reminders (00a7cc63-906b-4856-9dd3-b84efbb218ed)'
DEC = 'Avenue - Booking decision e-mail to member (95d91bb5-b7cf-404a-aed4-9b02d4ae2c3a)'
EXT = 'Avenue - Extension decision (6d9890b4-99f6-4b17-82b6-087fb12d40ad)'
FAIL = 'Avenue - Failed checklist alert (9e35967f-75b0-4f57-ae42-384827660f34)'
OVD = 'Avenue - Overdue exit checklist (1fca2bb8-2dc0-42c4-ab01-aee0c375d486)'
STATUS = "triggerOutputs()?['body/Status/Value']"
KIND = X("if(equals(triggerOutputs()?['body/Kind/Value'], 'Exit'), 'Check-Out', 'Check-In')")
DEC_SUBJECT = X(f"if(equals({STATUS}, 'Approved'), 'Reservation Approved', if(equals({STATUS}, 'Declined'), 'Reservation Not Approved', 'Reservation Cancelled'))")
DEC_BODY = X(f"if(equals({STATUS}, 'Approved'), outputs('Mail_html_approved'), if(equals({STATUS}, 'Declined'), outputs('Mail_html_declined'), outputs('Mail_html_cancelled')))")
DEC_NOTE = (f'One send for three mails (03, 12, 13). Add all three Composes (Mail_html_approved, Mail_html_declined, Mail_html_cancelled) right before the send, '
            f'inside Member_emails_on. Send Subject = {DEC_SUBJECT} ; send Body = {DEC_BODY} . The trigger condition only admits Approved, Declined and Cancelled, so the last branch is Cancelled. '
            'Keeps the old "Note from Flavors Culinary Hub | Hyattsville: <OverlapNote>" line, shown only when a note exists.')
OVERLAP_LOOP = '<<CHECK:overlap_loop>>'
TRASH_CODE = "first(coalesce(outputs('Get_facility_private')?['body/value'], json('[]')))?['TrashRoomCode']"
_NOTE = "coalesce(triggerOutputs()?['body/OverlapNote'], ' ')"
DEC_NOTEBLOCK = X(f"if(empty(trim({_NOTE})), ' ', concat('<p style=\"margin:0 0 16px;font-family:Manrope,Helvetica,Arial,sans-serif;font-size:16px;line-height:24px;color:#14262e;\"><b>Note from Flavors Culinary Hub | Hyattsville:</b> ', {esc(_NOTE)}, '</p>'))")

# (key, target flow, send action, To, BCC, Compose name, values, notes)
FLOWS = [
    ('reminder', N1, '<<CHECK: send action of section A (loop Each_24h); name not recorded, e.g. Send_24h>>', "unchanged: @{items('Each_24h')?['MemberId']}", '',
     'Mail_html_24h', dict(res('Each_24h', P_OUT), storage=P_OUT + '?open=storage'), 'The client\'s own text (24 Dec 2026).'),
    ('cleanup', N1, 'Send_end (section C, loop Each_end; name from the 7 Dec before-copy)', "unchanged: @items('Each_end')?['MemberId']", '',
     'Mail_html_end', dict(res('Each_end', P_OUT), cleanup=X("outputs('Cleanup_minutes')"), trashline=p(X("if(empty(" + TRASH_CODE + "), ' ', concat('Trash Room Access Code: ', " + esc("coalesce(" + TRASH_CODE + ", ' ')") + "))"))), 'The trash-room code is read from the staff-only list AvenueFacilityPrivate when the mail is sent; the line is left out while staff have not typed it (client, 24 Dec 2026).'),
    ('approved', DEC, 'Send_an_email_(V2) (inside Member_emails_on)', "unchanged: @{triggerOutputs()?['body/MemberId']}", '',
     'Mail_html_approved', dict(res(), decnote=DEC_NOTEBLOCK), DEC_NOTE),
    ('document', 'Avenue - Document renewal reminder (25a4d818-fb6b-4bf0-9221-3b177c128128)', 'Send_an_email_(V2) (inside Has_address, loop Apply_to_each)',
     "unchanged: @{items('Apply_to_each')?['MemberId']}", '', 'Mail_html_renewal',
     dict(SAMPLE, doc=X("coalesce(items('Apply_to_each')?['DocType']?['Value'], items('Apply_to_each')?['DocType'])"),
          stage=X("if(less(outputs('Days_left'), 0), 'has expired', if(equals(outputs('Days_left'), 0), 'expires today', if(equals(outputs('Days_left'), 1), 'expires in 1 day', concat('expires in ', string(outputs('Days_left')), ' days'))))")),
     'Stage text is the live Days_left expression. The heading stays "Document Expiring Soon" also for the one expired notice (approved wording).'),
    ('starts', 'Avenue - Booking reminders 3-2-1 h (e5bb9dc5-48c5-4545-8415-459f1505e3da)', 'Send_an_email_(V2) (inside Member_emails_on, loop Apply_to_each)',
     "unchanged: @{items('Apply_to_each')?['MemberId']}", '', 'Mail_html_321',
     dict(res('Apply_to_each'), left=X("outputs('Compose')") + ' ' + X("if(equals(string(outputs('Compose')), '1'), 'hour', 'hours')")),
     'Hours = the flow\'s level Compose (1-3): "starts in 3 hours" means the 3-hour level, as today.'),
    ('ending', N1, '<<CHECK: send action of section B (loop Each_soon); name not recorded, e.g. Send_soon>>', "unchanged: @{items('Each_soon')?['MemberId']}", '',
     'Mail_html_soon', dict(res('Each_soon', P_OUT), soon=X("outputs('Alert_minutes')")), ''),
    ('access', N1, '<<CHECK: send action of section D (loop Each_exit); name not recorded, e.g. Send_exit>>', "unchanged: @{items('Each_exit')?['MemberId']}", '',
     'Mail_html_exit', res('Each_exit', P_OUT), '"5 minutes" is fixed: section D fires 5 minutes before the access period ends.'),
    ('checkin-reminder', N2, 'Send_checkin (spec name, loop Each_current) <<CHECK: confirm the name in Code view>>', "unchanged: @{items('Each_current')?['MemberId']}", '',
     'Mail_html_checkin', res('Each_current', P_OUT), ''),
    ('checkin-missing', 'Avenue - Missed entry checklist (cce1b903-e986-4fe0-bd02-161ec825af35)', 'Send_an_email_(V2) (inside Member_emails_on, loop Apply_to_each)',
     "unchanged: @{items('Apply_to_each')?['MemberId']}", '', 'Mail_html_missed', res('Apply_to_each'), ''),
    ('checkout-missing', OVD, 'Send_an_email_(V2) (member mail, inside Member_emails_on, loop Apply_to_each)', "unchanged: @{items('Apply_to_each')?['MemberId']}", '',
     'Mail_html_exit_member', res('Apply_to_each'), 'The staff mail of this flow is 19.'),
    ('checklist-flagged', FAIL, '<<CHECK: member send action (subject "Checklist flagged for your Flavors reservation"); name not recorded>>',
     "unchanged: @{triggerOutputs()?['body/MemberId']} <<CHECK: confirm in Code view>>", '', 'Mail_html_flagged_member', dict(res(), kind=KIND),
     'Kind Exit reads "Check-Out", every other kind "Check-In". No answers in the mail (answers are read only in Avenue).'),
    ('declined', DEC, 'Send_an_email_(V2) (same send as 03)', 'as 03', '', 'Mail_html_declined', dict(res(), decnote=DEC_NOTEBLOCK), DEC_NOTE),
    ('cancelled', DEC, 'Send_an_email_(V2) (same send as 03)', 'as 03', '', 'Mail_html_cancelled', dict(res(), decnote=DEC_NOTEBLOCK), DEC_NOTE),
    ('extension-approved', EXT, '<<CHECK: send action in the Approved branch (mail "Extra time approved"); name not recorded>>', 'unchanged (the member) <<CHECK>>', '',
     'Mail_html_ext_yes', dict(res(), new_end=east("triggerOutputs()?['body/ExtensionTo']", 'h:mm tt')),
     'The trigger carries the values before the flow\'s own update, so the new end is ExtensionTo.'),
    ('extension-declined', EXT, '<<CHECK: send action in the Declined branch; name not recorded>>', 'unchanged (the member) <<CHECK>>', '',
     'Mail_html_ext_no', dict(res(), old_end=east("triggerOutputs()?['body/EndUtc']", 'h:mm tt')), ''),
    ('overlap', 'Avenue - Overlap note to other members (1cd15abe-446d-4981-a574-52de35bfe0f3)', '<<CHECK: send action inside the loop over the other reservations; name not recorded>>',
     f"unchanged: the other member's MemberId from the loop", '', 'Mail_html_overlap',
     dict(res(OVERLAP_LOOP), note=X(esc("triggerOutputs()?['body/OverlapNote']"))),
     f'Replace {OVERLAP_LOOP} (in the View Reservation link) with the name of the live loop over the other members\' reservations (e.g. Apply_to_each): the link opens the recipient\'s own reservation. '
     'The note is HTML-escaped. The member who caused the overlap is never named.'),
    ('staff-new-request', 'Avenue - New request alert to staff (d283e5e1-c16a-413d-b94e-40dddbff38f9)', '<<CHECK: send action inside the StaffAlertEmail condition; name not recorded>>',
     'unchanged: the facility StaffAlertEmail', '', 'Mail_html_new_request', dict(res(), member=X("triggerOutputs()?['body/MemberId']")),
     '<<CHECK: the live body "names the member". If it already reads BusinessName from an AvenueMembers lookup, put that expression in the Member value instead of MemberId.>>'),
    ('staff-failed-checklist', FAIL, '<<CHECK: staff send action (subject "Failed <kind> checklist"), inside the StaffAlertEmail condition; name not recorded>>',
     'unchanged: the facility StaffAlertEmail', '', 'Mail_html_flagged_staff', dict(SAMPLE, kind=KIND), 'No member name and no answers in the mail.'),
    ('staff-checkout-overdue', OVD, 'Send_an_email_(V2)_1 (staff mail, inside Condition_1)', "unchanged: @{first(outputs('Get_items')?['body/value'])?['StaffAlertEmail']}", '',
     'Mail_html_exit_staff', dict(SAMPLE, grace=X("outputs('Compose')")),
     'The minutes are the flow\'s ExitGraceMinutes (Compose). Counted from the reservation end, as the text says.'),
    ('notice', 'Avenue - Notice e-mail (sign in to view) (d89ad065-dc16-4bc4-8135-b9f98f680b52)', 'Send_an_email_(V2) (inside Member_emails_on)',
     'unchanged: automations@poweredbyavenue.com', "unchanged: @{join(body('Select'), ';')}", 'Mail_html_notice', SAMPLE,
     'Never the notice title or text (COM-01). One message carries at most 500 recipients (unchanged ceiling).'),
    ('staff-message', 'Avenue - Staff message e-mail (NEW, [PROPOSED build spec]: flows/expressions.md)', 'Send_batch (inside Each_batch)',
     'automations@poweredbyavenue.com', "@{join(items('Each_batch'), ';')}", 'Mail_html_staff',
     dict(SAMPLE, head=X("outputs('Head_safe')"), pre_staff=X("outputs('Head_safe')"), msg=p(X("outputs('Msg_safe')"))),
     'New flow: build it from flows/expressions.md "Avenue - Staff message e-mail" (Mail_html_staff is step 10 there; steps 1-5 above apply to its send). '
     'Head_safe and Msg_safe are the escaped heading and message. The staff app warns against payment, compliance or health details. Client OK needed first (COM-02).'),
    ('checkin-trash', 'Avenue - Check-in submission (85b9e552-7f0b-4a09-8779-a92b1f342888) [PROPOSED, not built: flows/expressions.md]',
     '<<CHECK: new send action (e.g. Send_trash_code, Send an email (V2), connection "Avenue mail (automations)"); add it in the branch that creates the AvenueCheckIns row, only for Kind Entry, after Create_item, inside a Trash_mail_on gate (Member_emails_on and a non-empty TrashRoomCode)>>',
     "@{triggerOutputs()?['body/Author/Email']} (the member who sent the Check-In)", '', 'Mail_html_trash',
     dict(SAMPLE, trashcode=X(esc("coalesce(" + TRASH_CODE + ", ' ')"))),
     'New private list AvenueFacilityPrivate (staff and owner Contribute, members none; [PROPOSED], not provisioned) with FacilityId and TrashRoomCode (single line, staff-only, filled in by Flavors staff; the value is never written in source, docs, chat or flows). '
     'The code is read at run time by Get_facility_private (new action in this flow, runs as automations@: Get items, AvenueFacilityPrivate, FacilityId eq \'flavors-hyattsville\', top 1). '
     'Fact label "Trash Room access code" <<CHECK: wording to be confirmed by the developer>>'),
]

def flow_html(v, key):
    h, pre, body = dict(MAILS)[key](v)
    s = frame(h, body, LOGO_URL, pre).replace('\n', '')
    s = re.sub(r'>\s+<', '><', s)
    # Power Automate: '@' starts an expression (a literal one is '@@'); a pasted '' is dropped by the classic designer.
    assert '@' not in re.sub(r'@\{', '', s), key
    assert "''" not in s, key
    return h, s

def write_flow_files():
    out = os.path.join(HERE, 'flows'); os.makedirs(out, exist_ok=True)
    for f in os.listdir(out):
        if f.endswith('.txt'): os.remove(os.path.join(out, f))
    for i, (key, flow, action, to, bcc, comp, v, note) in enumerate(FLOWS, 1):
        h, s = flow_html(v, key)
        dec = key in ('approved', 'declined', 'cancelled')
        subject, body = (DEC_SUBJECT, DEC_BODY) if dec else (h, X(f"outputs('{comp}')"))
        head = [f'# {i:02d} {dict(MAILS)[key](SAMPLE)[0]}  (approved wording, developer 8 Dec 2026)',
                f'Target flow:    {flow}',
                f'Send action:    {action}',
                f'To:             {to}',
                f'BCC:            {bcc or "none"}',
                f'Subject:        {subject}',
                f'Compose:        {comp}',
                '',
                'Steps (as automations@, before-copy of the send action first):',
                f'1. Add a "Compose" action named {comp} directly before the send action, in the same branch.',
                '2. Paste the one line under "HTML" into its Inputs. A Compose keeps raw HTML; the send body\'s rich-text editor rewrites it.',
                f'3. Send action: Body = {body} (body editor in code view </>, nothing else in the field), Subject = as above (expressions in the expression editor).',
                '4. Change nothing else: To, Reply To, Importance, the conditions (Member_emails_on, Test_only, recipient guards, Alerts_on) and every marker update stay as they are.',
                '5. Save, re-read Code view (Body must be exactly the expression above), then check the next run in run history.',
                ]
        if note: head += ['', 'Notes: ' + note]
        open(os.path.join(out, f'{i:02d}-{key}.txt'), 'w').write('\n'.join(head) + '\n\nHTML\n' + s + '\n')
    return len(FLOWS)

def main():
    # template.html: the frame with slots (the flows use the files in flows/, which carry the frame already filled).
    open(os.path.join(HERE, 'template.html'), 'w').write(frame('{{HEADING}}', '{{CONTENT}}', LOGO_URL, '{{PREHEADER}}'))
    tiles = []
    for i, (key, mail) in enumerate(MAILS):
        h, pre, body = mail(SAMPLE)
        doc = html.escape(frame(h, body, LOGO_URL, pre), quote=True)
        tiles.append(f'''<section class="mail"><h2>{i + 1}. {h}</h2>
<div class="pair"><div><span>Desktop, 640 px</span><iframe srcdoc="{doc}" style="width:640px" title="{h} desktop"></iframe></div>
<div><span>Phone, 375 px</span><iframe srcdoc="{doc}" style="width:375px" title="{h} phone"></iframe></div></div></section>''')
    page = f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Avenue e-mail template, preview</title>
<style>
body{{margin:0;background:#e9edef;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;color:{INK}}}
header{{padding:32px 40px 8px}} h1{{font-family:Georgia,serif;font-size:32px;margin:0 0 8px}}
.legend{{display:flex;gap:24px;flex-wrap:wrap;padding:0 40px 16px;font-size:14px;color:{MUTED}}}
.legend b{{color:{INK}}}
.mail{{padding:24px 40px;border-top:1px solid #d5dde1}} .mail h2{{font-size:18px;margin:0 0 12px}}
.pair{{display:flex;gap:32px;align-items:flex-start;flex-wrap:wrap}} .pair span{{display:block;font-size:13px;color:{MUTED};margin-bottom:6px}}
iframe{{border:0;background:#fff;border-radius:12px;box-shadow:0 1px 3px rgba(0,0,0,.08)}}
</style></head><body>
<header><h1>Avenue e-mail template</h1></header>
<div class="legend"><span><b>Fixed:</b> header (Flavors wordmark), body layout and type, footer (Avenue mark linked to the portal, &copy; B Street HQ). One left edge and one 32px gutter for every block.</span>
<span><b>Changes per e-mail:</b> the heading and the message (paragraphs, sub-headings, a list, the reservation facts, one or two buttons).</span></div>
{''.join(tiles)}
<script>document.querySelectorAll('iframe').forEach(f=>f.addEventListener('load',()=>{{f.style.height=f.contentDocument.documentElement.scrollHeight+'px'}}));</script>
</body></html>'''
    open(os.path.join(HERE, 'preview.html'), 'w').write(page)
    n = write_flow_files()
    print(f'wrote template.html, preview.html and {n} files in flows/')

if __name__ == '__main__':
    main()
