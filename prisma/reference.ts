/** Countries, boards, levels, subjects and plans. Facts about boards are limited to names; syllabuses are added by administrators. */
import type { PrismaClient } from "../src/generated/prisma/client";
import { DEFAULT_PLANS } from "../src/lib/plans";

// Provider lists are starting points. Confirm each with the provider for your own merchant account, then edit in Admin → Countries.
const COUNTRIES: [string, string, string, string[]][] = [
  ["LR", "Liberia", "LRD", ["mtn_momo", "stripe", "flutterwave", "manual"]],
  ["NG", "Nigeria", "NGN", ["paystack", "flutterwave", "manual"]],
  ["GH", "Ghana", "GHS", ["paystack", "flutterwave", "manual"]],
  ["SL", "Sierra Leone", "SLE", ["stripe", "flutterwave", "manual"]],
  ["GM", "The Gambia", "GMD", ["stripe", "flutterwave", "manual"]],
  ["KE", "Kenya", "KES", ["paystack", "flutterwave", "manual"]],
  ["UG", "Uganda", "UGX", ["flutterwave", "manual"]],
  ["TZ", "Tanzania", "TZS", ["flutterwave", "manual"]],
  ["RW", "Rwanda", "RWF", ["flutterwave", "manual"]],
  ["ZM", "Zambia", "ZMW", ["flutterwave", "manual"]],
  ["ZA", "South Africa", "ZAR", ["paystack", "flutterwave", "manual"]],
  ["CM", "Cameroon", "XAF", ["flutterwave", "manual"]],
];
const ALL = COUNTRIES.map((c) => c[0]);
const BOARDS: { code: string; name: string; examName: string; countries: string[] }[] = [
  { code: "WAEC-LR", name: "WAEC Liberia", examName: "WASSCE / Liberia Senior High School Certificate Examination", countries: ["LR"] },
  { code: "WAEC-NG", name: "WAEC Nigeria", examName: "WASSCE", countries: ["NG"] },
  { code: "NECO", name: "National Examinations Council", examName: "NECO SSCE", countries: ["NG"] },
  { code: "JAMB", name: "Joint Admissions and Matriculation Board", examName: "UTME (university entrance)", countries: ["NG"] },
  { code: "WAEC-GH", name: "WAEC Ghana", examName: "WASSCE", countries: ["GH"] },
  { code: "WAEC-SL", name: "WAEC Sierra Leone", examName: "WASSCE", countries: ["SL"] },
  { code: "WAEC-GM", name: "WAEC The Gambia", examName: "WASSCE", countries: ["GM"] },
  { code: "KNEC", name: "Kenya National Examinations Council", examName: "KCSE", countries: ["KE"] },
  { code: "UNEB", name: "Uganda National Examinations Board", examName: "UCE / UACE", countries: ["UG"] },
  { code: "IELTS", name: "IELTS", examName: "IELTS Academic and General Training", countries: ALL },
  { code: "TOEFL", name: "TOEFL", examName: "TOEFL iBT", countries: ALL },
  { code: "UNI", name: "University entrance", examName: "University entrance examinations", countries: ALL },
];
const LEVELS: [string, string][] = [["SHS1", "Senior secondary 1 / Grade 10"], ["SHS2", "Senior secondary 2 / Grade 11"], ["SHS3", "Senior secondary 3 / Grade 12"], ["ADULT", "University entrance and adult learners"]];
const SUBJECTS = ["Mathematics", "English Language", "Biology", "Chemistry", "Physics", "Economics", "Geography", "Government", "History", "Literature in English", "Agricultural Science", "Commerce", "Financial Accounting", "Computer Studies", "Civic Education", "Academic Writing"];

export async function seedReference(db: PrismaClient) {
  for (const [code, name, currency, paymentProviders] of COUNTRIES) await db.country.upsert({ where: { code }, create: { code, name, currency, paymentProviders }, update: {} });
  for (const b of BOARDS) await db.examBoard.upsert({ where: { code: b.code }, create: { code: b.code, name: b.name, examName: b.examName, countries: { connect: b.countries.map((code) => ({ code })) } }, update: {} });
  for (const [i, [code, name]] of LEVELS.entries()) await db.academicLevel.upsert({ where: { code }, create: { code, name, order: i }, update: {} });
  for (const name of SUBJECTS) {
    const slug = name.toLowerCase().replace(/ /g, "-");
    await db.subject.upsert({ where: { slug }, create: { slug, name }, update: {} });
  }
  // update: {} keeps any change an administrator has made
  for (const { usd, ...plan } of DEFAULT_PLANS) {
    const data = { ...plan, features: [...plan.features] };
    const row = await db.plan.upsert({ where: { code: plan.code }, create: data, update: {} });
    if (usd && !(await db.planPrice.count({ where: { planId: row.id, countryCode: null } })))
      await db.planPrice.createMany({ data: [{ planId: row.id, interval: "MONTH", currency: "USD", amountMinor: usd[0] }, { planId: row.id, interval: "YEAR", currency: "USD", amountMinor: usd[1] }] });
  }
}
