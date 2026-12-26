// Lead email campaigns. Run: npm run test:unit
// The database tests need local Postgres (npm run db:up). They work in a throwaway schema and use a
// mocked mailer, so no email leaves the machine.
import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";
import postgres from "postgres";
import { checkLeads, fileProblem, guessMapping, parseCsv } from "../../src/lib/campaign/csv.ts";
import { buildMessage, render, templateProblems, type Message } from "../../src/lib/campaign/template.ts";
import type { Mailer } from "../../src/lib/campaign/mailer.ts";
import { xlsxToCsv } from "../../src/lib/campaign/xlsx.ts";
import { TEST_KEY, changeCampaign, createCampaign, lookupEmails, suppress, tick, unsubscribe } from "../../src/lib/campaign/store.ts";

const mapping = { name: 0, company_name: 1, email: 2 };
const sender = { from: "hello@sysvelop.com", postalAddress: "1 Test Street", siteUrl: "https://example.test" };
const template = { subject: "Hello {{name}}", body: "Hi {{name}},\n\nI saw {{ company_name }}." };

test("CSV: BOM, quoted commas, doubled quotes, line breaks in quotes, CRLF", () => {
  const rows = parseCsv('\uFEFFname,company_name,email\r\n"Lee, Sam","The ""Best"" Co",a@b.co\r\n"Two\nLines",Zoë Café,c@d.co');
  assert.deepEqual(rows[0], ["name", "company_name", "email"]);
  assert.deepEqual(rows[1], ["Lee, Sam", 'The "Best" Co', "a@b.co"]);
  assert.deepEqual(rows[2], ["Two\nLines", "Zoë Café", "c@d.co"]);
  assert.throws(() => parseCsv('a,b\n"open,1'), /never closed/);
  assert.match(fileProblem("Zo\uFFFD")!, /UTF-8/);
});

test("CSV: column guessing, blank rows and every rejection reason", () => {
  assert.deepEqual(guessMapping(["E-mail Address", "Company", "Full Name"]), { name: 2, company_name: 1, email: 0, email_subject: -1, email_content: -1 });
  assert.deepEqual(guessMapping(["Name", "Company Name", "Email", "Email Subject", "Email Content"]), {
    name: 0,
    company_name: 1,
    email: 2,
    email_subject: 3,
    email_content: 4,
  });
  const rows = parseCsv(
    [
      "name,company_name,email",
      "Ann,A Co,Ann@A.co",
      "",
      ",,",
      "Bo,,bo@b.co",
      "Cy,C Co,not-an-email",
      "Di,D Co,\"d@d.co,e@e.co\"",
      "Ann again,A Co,ann@a.co",
      "Ed,E Co,gone@e.co",
      "Fi,F Co,old@f.co",
    ].join("\n"),
  );
  const { valid, rejected } = checkLeads(rows, mapping, { suppressed: new Set(["gone@e.co"]), emailed: new Set(["old@f.co"]) });
  assert.deepEqual(valid, [{ row: 2, name: "Ann", companyName: "A Co", email: "ann@a.co" }]);
  assert.deepEqual(
    rejected.map((r) => [r.row, r.reason]),
    [[5, "missing field"], [6, "invalid email"], [7, "invalid email"], [8, "duplicate"], [9, "unsubscribed"], [10, "already emailed"]],
  );
});

test("template: unknown, unclosed and empty placeholders are blocked", () => {
  assert.deepEqual(templateProblems(template.subject, template.body), []);
  assert.deepEqual(templateProblems("Hi {{first}}", "{{name"), ["Unknown placeholder {{first}}.", "A placeholder is missing a bracket."]);
  assert.throws(() => render("{{name}}", { name: " ", companyName: "x" }), /No value/);
  assert.equal(render("{{company_name}}", { name: "a", companyName: "$& {{name}}" }), "$& {{name}}");
});

test("message: HTML is escaped, no header injection, plain text and unsubscribe headers", () => {
  const m = buildMessage(template, { name: "Eve\r\nBcc: x@y.z", companyName: "<img src=x>", email: "eve@e.co" }, "tok", sender);
  assert.ok(!/[\r\n]/.test(m.subject + m.to.name));
  assert.ok(m.html.includes("&lt;img src=x&gt;") && !m.html.includes("<img"));
  assert.ok(m.text.includes("<img src=x>") && m.text.includes("https://example.test/unsubscribe/tok") && m.text.includes("1 Test Street"));
  const list = m.headers["List-Unsubscribe"] as { value: string };
  assert.equal(list.value, "<https://example.test/api/unsubscribe/tok>, <mailto:hello@sysvelop.com?subject=unsubscribe>");
  assert.equal(m.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
});

test("message: URLs and markdown links are clickable while unsafe markup stays escaped", () => {
  const m = buildMessage(
    {
      subject: "Apply now",
      body: "Visit https://careers.sysvelop.com/roles/bd. Or www.sysvelop.com! Also [Apply here](https://careers.sysvelop.com).\nIgnore javascript:alert(1) and <script>x</script>.",
    },
    { name: "Ali", companyName: "Acme", email: "ali@acme.co" },
    "tok",
    sender,
  );
  assert.ok(m.html.includes('<a href="https://careers.sysvelop.com/roles/bd" target="_blank" rel="noopener noreferrer"'));
  assert.ok(m.html.includes(">https://careers.sysvelop.com/roles/bd</a>."));
  assert.ok(m.html.includes('<a href="https://www.sysvelop.com" target="_blank" rel="noopener noreferrer"'));
  assert.ok(m.html.includes(">Apply here</a>"));
  assert.ok(!m.html.includes('href="javascript:'));
  assert.ok(m.html.includes("&lt;script&gt;x&lt;/script&gt;"));
});

test("CSV & message: optional email_subject and email_content columns override campaign template per lead", () => {
  const rows = parseCsv(
    [
      "Name,Company Name,Email,Email Subject,Email Content",
      'Ali,Acme,ali@acme.co,Pitch for {{company_name}},"Hi {{name}},\n\nCustom pitch for {{company_name}}."',
      "Sara,Beta,sara@beta.co,,",
    ].join("\n"),
  );
  const map = guessMapping(rows[0]);
  assert.equal(map.email_subject, 3);
  assert.equal(map.email_content, 4);
  const { valid, rejected } = checkLeads(rows, map);
  assert.equal(rejected.length, 0);
  assert.equal(valid[0].emailSubject, "Pitch for {{company_name}}");
  assert.equal(valid[0].emailContent, "Hi {{name}},\n\nCustom pitch for {{company_name}}.");
  assert.equal(valid[1].emailSubject, undefined);
  assert.equal(valid[1].emailContent, undefined);

  assert.deepEqual(templateProblems("", "", { subjectOptional: true, bodyOptional: true }), []);
  const customMsg = buildMessage({ subject: "", body: "" }, valid[0], "tok1", sender);
  assert.equal(customMsg.subject, "Pitch for Acme");
  assert.ok(customMsg.text.includes("Hi Ali,\n\nCustom pitch for Acme."));
  const fallbackMsg = buildMessage({ subject: "Hello {{name}}", body: "Fallback for {{company_name}}" }, valid[1], "tok2", sender);
  assert.equal(fallbackMsg.subject, "Hello Sara");
  assert.ok(fallbackMsg.text.includes("Fallback for Beta"));
});

/** A minimal zip: enough of the format for the reader, with deflated entries like Excel writes. */
function zip(files: Record<string, string>) {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = deflateRawSync(Buffer.from(text));
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt16LE(name.length, 26);
    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0);
    head.writeUInt16LE(8, 10);
    head.writeUInt32LE(data.length, 20);
    head.writeUInt16LE(name.length, 28);
    head.writeUInt32LE(offset, 42);
    locals.push(local, Buffer.from(name), data);
    central.push(head, Buffer.from(name));
    offset += 30 + name.length + data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, directory, end])).buffer;
}

test("Excel: first sheet, shared and inline strings, gaps and escaping become the same CSV rows", async () => {
  const workbook = zip({
    "xl/workbook.xml": '<workbook><sheets><sheet name="Leads" sheetId="1" r:id="rId7"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="rId7" Target="worksheets/sheet3.xml"/></Relationships>',
    "xl/sharedStrings.xml": "<sst><si><t>name</t></si><si><t>company name</t></si><si><t>email</t></si><si><r><t>Sam </t></r><r><t>Lee</t></r></si></sst>",
    "xl/worksheets/sheet3.xml":
      '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>' +
      '<row r="3"><c r="A3" t="s"><v>3</v></c><c r="B3" t="inlineStr"><is><t>Crumb &amp; Co, "Ltd"</t></is></c><c r="C3" t="str"><v>sam@x.co</v></c></row>' +
      '<row r="4"><c r="A4" s="1"/><c r="B4" t="inlineStr"><is><t>No name</t></is></c></row></sheetData></worksheet>',
  });
  const rows = parseCsv(await xlsxToCsv(workbook));
  assert.deepEqual(rows, [["name", "company name", "email"], [""], ["Sam Lee", 'Crumb & Co, "Ltd"', "sam@x.co"], ["", "No name"]]);
  const { valid, rejected } = checkLeads(rows, guessMapping(rows[0]));
  assert.deepEqual([valid[0].row, rejected[0].row, rejected[0].reason], [3, 4, "missing field"]);
  await assert.rejects(xlsxToCsv(new TextEncoder().encode("not a zip at all, just text here").buffer), /can't be read/);
});

const url = process.env.TEST_DATABASE_URL || "postgresql://sysvelop:sysvelop@localhost:5433/sysvelop";
assert.match(url, /@(localhost|127\.0\.0\.1)[:/]/, "Tests only run against a local database");
const schema = `campaign_test_${process.pid}`;
const admin = postgres(url, { max: 1, onnotice: () => {} });
const reachable = await admin`select 1`.then(() => true, () => false);

describe("sending", { skip: reachable ? false : "No local Postgres: run npm run db:up" }, () => {
  const sql = postgres(url, { max: 5, connection: { search_path: schema }, onnotice: () => {} });

  before(async () => {
    await admin.unsafe(`create schema ${schema}`);
    await sql.unsafe(readFileSync("prisma/migrations/20261215000000_email_campaigns/migration.sql", "utf8"));
    await sql.unsafe(readFileSync("prisma/migrations/20261220154500_recipient_email_content/migration.sql", "utf8"));
    await sql.unsafe(readFileSync("prisma/migrations/20261220155200_recipient_email_subject/migration.sql", "utf8"));
  });
  after(async () => {
    await sql.end();
    await admin.unsafe(`drop schema ${schema} cascade`);
  });
  beforeEach(async () => {
    await sql`truncate campaigns, suppressions cascade`;
    await sql`update mail_state set locked_until = null, next_send_at = null, errors = 0`;
  });

  function mock(fail?: (m: Message) => unknown) {
    const sent: string[] = [];
    const mailer: Mailer = {
      async verify() {},
      async send(m) {
        const error = fail?.(m);
        if (error) throw error;
        sent.push(m.to.address);
      },
    };
    return { sent, mailer };
  }
  const run = (mailer: Mailer, over: { dailyCap?: number; intervalSeconds?: number } = {}) =>
    tick(sql, { mailer, sender, dailyCap: 100, intervalSeconds: 0, timeZone: "Europe/London", budgetMs: 5000, ...over });
  const queue = (n: number, requestKey = "key-1") =>
    createCampaign(sql, {
      requestKey,
      name: "c",
      ...template,
      leads: Array.from({ length: n }, (_, i) => ({ row: i + 2, name: `L${i}`, companyName: "Co", email: `l${i}@x.co` })),
    });
  const statuses = async () =>
    (await sql<{ status: string }[]>`select status::text from campaign_recipients order by position`).map((r) => r.status);
  const campaign = async () => (await sql<{ status: string; note: string }[]>`select status::text, note from campaigns`)[0];

  test("one message per lead, then the campaign completes", async () => {
    await queue(3);
    const { sent, mailer } = mock();
    assert.deepEqual(await run(mailer), { sent: 3, stopped: "idle" });
    assert.deepEqual(sent, ["l0@x.co", "l1@x.co", "l2@x.co"]);
    assert.equal((await campaign()).status, "COMPLETED");
  });

  test("test mode: test campaigns go only to the admin, and the live sender ignores them", async () => {
    await queue(2, `${TEST_KEY}abc`);
    const live = mock();
    assert.equal((await run(live.mailer)).sent, 0);
    assert.deepEqual(await statuses(), ["PENDING", "PENDING"]);

    const seen: Message[] = [];
    const local: Mailer = { async verify() {}, async send(m) { seen.push(m); } };
    const locally = () =>
      tick(sql, { mailer: local, sender, dailyCap: 100, intervalSeconds: 0, timeZone: "UTC", budgetMs: 5000, redirectTo: "me@admin.test" });
    await locally();
    assert.deepEqual(seen.map((m) => m.to.address), ["me@admin.test", "me@admin.test"]);
    assert.ok(seen.every((m) => m.text.includes("/unsubscribe/test") && !m.text.includes("@x.co")));
    assert.equal((await lookupEmails(sql, ["l0@x.co"])).emailed.size, 0, "a test run doesn't use up a lead");

    await queue(1, "real-key");
    await locally();
    assert.equal(seen.length, 2, "test mode never sends a real campaign");
  });

  test("duplicates: double click, concurrent runs, a second run and a restart send nothing twice", async () => {
    const [a, b] = await Promise.all([queue(5), queue(5)]);
    assert.equal(a, b);
    const { sent, mailer } = mock();
    await Promise.all([run(mailer), run(mailer), run(mailer)]);
    await run(mailer);
    assert.equal(sent.length, 5);
    assert.equal(new Set(sent).size, 5);
    assert.ok((await lookupEmails(sql, ["l0@x.co"])).emailed.has("l0@x.co"));
  });

  test("duplicates: a row left mid-send by a crash is never resent automatically", async () => {
    await queue(1);
    await sql`update campaign_recipients set status = 'SENDING'`;
    const { sent, mailer } = mock();
    await run(mailer);
    assert.deepEqual(sent, []);
    assert.deepEqual(await statuses(), ["FAILED"]);
  });

  test("daily cap: stops at the cap and resumes the next day", async () => {
    await queue(3);
    const { sent, mailer } = mock();
    assert.equal((await run(mailer, { dailyCap: 2 })).stopped, "cap");
    assert.equal((await run(mailer, { dailyCap: 2 })).sent, 0);
    assert.equal(sent.length, 2);
    await sql`update campaign_recipients set sent_at = sent_at - interval '1 day' where status = 'SENT'`;
    assert.equal((await run(mailer, { dailyCap: 2 })).sent, 1);
  });

  test("throttle: one message per interval", async () => {
    await queue(3);
    const { sent, mailer } = mock();
    assert.equal((await run(mailer, { intervalSeconds: 60 })).stopped, "waiting");
    assert.equal(sent.length, 1);
  });

  test("suppression: checked before every send, including after queueing", async () => {
    await queue(3);
    await suppress(sql, "L1@x.co", "test");
    await sql`insert into suppressions (email, reason) values ('l2@x.co', 'added behind our back')`;
    const { sent, mailer } = mock();
    await run(mailer);
    assert.deepEqual(sent, ["l0@x.co"]);
    assert.deepEqual(await statuses(), ["SENT", "SKIPPED", "SKIPPED"]);
    assert.ok((await lookupEmails(sql, ["l1@x.co"])).suppressed.has("l1@x.co"));
  });

  test("suppression: the unsubscribe link adds the address", async () => {
    await queue(1);
    const [{ unsubscribe_token }] = await sql`select unsubscribe_token from campaign_recipients`;
    assert.equal(await unsubscribe(sql, "nope"), false);
    assert.equal(await unsubscribe(sql, unsubscribe_token), true);
    assert.deepEqual(await statuses(), ["SKIPPED"]);
  });

  test("errors: 4xx retries, 5xx fails the row, no reply is marked as maybe sent", async () => {
    await queue(3);
    let tries = 0;
    const { mailer } = mock((m) => {
      if (m.to.address === "l0@x.co" && tries++ === 0) return Object.assign(new Error("busy"), { responseCode: 451 });
      if (m.to.address === "l1@x.co") return Object.assign(new Error("no such user"), { responseCode: 550 });
      if (m.to.address === "l2@x.co") return Object.assign(new Error("Timeout"), { code: "ETIMEDOUT" });
    });
    await run(mailer);
    assert.deepEqual(await statuses(), ["SENT", "FAILED", "FAILED"]);
    const [{ error }] = await sql`select error from campaign_recipients where email = 'l2@x.co'`;
    assert.match(error, /May have been sent/);
    const known = await lookupEmails(sql, ["l1@x.co", "l2@x.co"]);
    assert.deepEqual([...known.emailed], ["l2@x.co"], "a maybe-sent address is not queued again; a refused one can be");
    assert.equal(await changeCampaign(sql, (await sql`select id from campaigns`)[0].id, "retry"), true);
    assert.deepEqual(await statuses(), ["SENT", "PENDING", "FAILED"], "a maybe-sent row is not retried");
  });

  test("errors: repeated failures pause, a bad password pauses at once, pause and cancel hold", async () => {
    const id = await queue(8);
    await run(mock(() => Object.assign(new Error("rejected"), { responseCode: 550 })).mailer);
    assert.equal((await campaign()).status, "PAUSED");
    assert.equal((await statuses()).filter((s) => s === "FAILED").length, 5);

    assert.equal(await changeCampaign(sql, id, "resume"), true);
    await run(mock(() => Object.assign(new Error("535 auth"), { code: "EAUTH" })).mailer);
    assert.match((await campaign()).note, /sign-in failed/);
    assert.equal((await statuses()).filter((s) => s === "PENDING").length, 3);

    assert.equal(await changeCampaign(sql, id, "cancel"), true);
    const ok = mock();
    await run(ok.mailer);
    assert.deepEqual(ok.sent, []);
    assert.equal((await statuses()).filter((s) => s === "PENDING").length, 0);
    assert.equal(await changeCampaign(sql, id, "retry"), false);
  });
});

after(() => admin.end());
