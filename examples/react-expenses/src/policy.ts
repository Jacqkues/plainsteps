// The expense policy: pure rules, no UI. The .feature files are its spec.

export type Category = "meal" | "hotel" | "train" | "mileage" | "other"
export type Currency = "EUR" | "USD" | "GBP"
export type City = "paris" | "lyon" | "other"
export type Power = "3" | "4" | "5" | "6" | "7"

export type Person = { id: string; name: string; role: "employee" | "manager" | "finance" | "cfo"; approver: string }

export const people: Person[] = [
  { id: "lea", name: "Léa Martin", role: "employee", approver: "marc" },
  { id: "marc", name: "Marc Dubois", role: "manager", approver: "sofia" },
  { id: "sofia", name: "Sofia Rossi", role: "finance", approver: "marc" },
  { id: "nadia", name: "Nadia Benali", role: "cfo", approver: "marc" },
]
/** Finance and the CFO see every expense and pay them. */
export const paysOut = (id: string) => person(id).role === "finance" || person(id).role === "cfo"
export const person = (id: string) => people.find((p) => p.id === id)!

export const categories: { value: Category; label: string }[] = [
  { value: "meal", label: "Meal" },
  { value: "hotel", label: "Hotel" },
  { value: "train", label: "Train" },
  { value: "mileage", label: "Mileage" },
  { value: "other", label: "Other" },
]
export const currencies: { value: Currency; label: string }[] = [
  { value: "EUR", label: "EUR" },
  { value: "USD", label: "USD" },
  { value: "GBP", label: "GBP" },
]
export const cities: { value: City; label: string }[] = [
  { value: "paris", label: "Paris" },
  { value: "lyon", label: "Lyon" },
  { value: "other", label: "Elsewhere" },
]
export const powers: { value: Power; label: string }[] = [
  { value: "3", label: "3 CV" },
  { value: "4", label: "4 CV" },
  { value: "5", label: "5 CV" },
  { value: "6", label: "6 CV" },
  { value: "7", label: "7 CV and more" },
]

/** Euros for one unit of each currency, fixed for the month. */
export const rates: Record<Currency, number> = { EUR: 1, USD: 0.92, GBP: 1.17 }
/** Cap per guest for a meal, guests including the employee. */
export const MEAL_CAP = 25
/** Cap per night for a hotel. */
export const NIGHT_CAP: Record<City, number> = { paris: 150, lyon: 120, other: 100 }
/** Euros per kilometer by fiscal horsepower, French scale for the first 5,000 km. */
export const KM_RATE: Record<Power, number> = { "3": 0.529, "4": 0.606, "5": 0.636, "6": 0.665, "7": 0.697 }
/** A receipt is required above this amount, in euros, except for mileage. */
export const RECEIPT_FROM = 25
/** Expenses older than this many days can't be claimed. */
export const MAX_AGE_DAYS = 90
/** At or below this amount, an expense is approved without a manager. */
export const AUTO_APPROVE_UP_TO = 50
/** Above this amount, finance approves after the manager. */
export const FINANCE_ABOVE = 1000

export type Draft = {
  description: string
  category: Category | null
  date: string | null
  currency: Currency
  amount: number | null
  guests: number
  city: City | null
  nights: number
  km: number | null
  power: Power | null
  receipt: boolean
  justification: string
}

export const emptyDraft: Draft = {
  description: "",
  category: null,
  date: null,
  currency: "EUR",
  amount: null,
  guests: 1,
  city: null,
  nights: 1,
  km: null,
  power: null,
  receipt: false,
  justification: "",
}

export type Status = "waiting-manager" | "waiting-finance" | "approved" | "rejected" | "paid"

export type Expense = {
  id: number
  owner: string
  description: string
  category: Category
  date: string
  claimed: number
  reimbursed: number
  status: Status
  approvals: string[]
  paidBy?: string
  reason?: string
}

const cents = (n: number) => Math.round(n * 100) / 100
export const euros = (n: number) => `${n.toFixed(2)} €`

/** What the claim is worth in euros, before the policy caps it. */
export function claimed(d: Draft): number | null {
  if (d.category === "mileage") return d.km !== null && d.power ? cents(d.km * KM_RATE[d.power]) : null
  return d.amount !== null ? cents(d.amount * rates[d.currency]) : null
}

/** The most the policy reimburses for this draft, or null when uncapped. */
export function cap(d: Draft): number | null {
  if (d.category === "meal") return MEAL_CAP * Math.max(1, d.guests)
  if (d.category === "hotel" && d.city) return NIGHT_CAP[d.city] * Math.max(1, d.nights)
  return null
}

export function reimbursed(d: Draft): number | null {
  const value = claimed(d)
  if (value === null) return null
  const limit = cap(d)
  return limit === null ? value : Math.min(value, limit)
}

const day = 86_400_000
export function isWeekend(date: string) {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay()
  return weekday === 0 || weekday === 6
}

/** Every rule the draft breaks, in the words the employee reads. */
export function problems(d: Draft, today: string): string[] {
  const out: string[] = []
  if (!d.description.trim()) out.push("Add a description.")
  if (!d.category) out.push("Choose a category.")
  if (!d.date) out.push("Add the date of the expense.")
  else {
    const age = (Date.parse(today) - Date.parse(d.date)) / day
    if (age < 0) out.push("The date can't be in the future.")
    else if (age > MAX_AGE_DAYS) out.push(`Expenses older than ${MAX_AGE_DAYS} days can't be claimed.`)
  }
  if (d.category === "mileage") {
    if (!d.km) out.push("Add the distance.")
    if (!d.power) out.push("Choose the car power.")
  } else if (d.category) {
    if (!d.amount) out.push("Add the amount.")
    if (d.category === "hotel" && !d.city) out.push("Choose the city of the hotel.")
    const value = claimed(d)
    if (value !== null && value > RECEIPT_FROM && !d.receipt) out.push(`A receipt is required above ${RECEIPT_FROM} €.`)
  }
  if (d.category === "meal" && d.date && isWeekend(d.date) && !d.justification.trim())
    out.push("A weekend meal needs a justification.")
  return out
}

/** Where a new expense goes, by what it reimburses. */
export function firstStatus(amount: number): Status {
  return amount <= AUTO_APPROVE_UP_TO ? "approved" : "waiting-manager"
}

/**
 * Who must act on an expense now, if anyone. Finance approves second: Sofia, or the CFO when
 * Sofia owns the expense or approved it already, so two different people always approve.
 */
export function approverOf(expense: Expense): string | null {
  if (expense.status === "waiting-manager") return person(expense.owner).approver
  if (expense.status === "waiting-finance")
    return expense.owner === "sofia" || expense.approvals.includes("sofia") ? "nadia" : "sofia"
  return null
}

/** Approves as `by`, or says why not. */
export function approve(expense: Expense, by: string): Expense | string {
  if (expense.owner === by) return "You can't approve your own expense."
  if (expense.status === "approved" || expense.status === "paid") return "This expense is already approved."
  if (expense.status === "rejected") return "This expense was rejected."
  if (approverOf(expense) !== by) return `Only ${person(approverOf(expense)!).name} can approve this expense now.`
  const next: Status =
    expense.status === "waiting-manager" && expense.reimbursed > FINANCE_ABOVE ? "waiting-finance" : "approved"
  return { ...expense, status: next, approvals: [...expense.approvals, by] }
}

export function reject(expense: Expense, by: string, reason: string): Expense | string {
  if (!reason.trim()) return "A reason is required to reject an expense."
  if (expense.owner === by) return "You can't reject your own expense."
  if (approverOf(expense) !== by) return "You can only reject an expense waiting for you."
  return { ...expense, status: "rejected", reason: reason.trim() }
}

export function pay(expense: Expense, by: string): Expense | string {
  if (!paysOut(by)) return "Only finance can pay an expense."
  if (expense.owner === by) return "You can't pay your own expense."
  if (expense.status !== "approved") return "Only an approved expense can be paid."
  return { ...expense, status: "paid", paidBy: by }
}

export function statusLabel(expense: Expense): string {
  const approver = approverOf(expense)
  if (approver) return `Waiting for ${person(approver).name}`
  return { approved: "Approved", rejected: "Rejected", paid: "Paid" }[expense.status as "approved" | "rejected" | "paid"]
}

/** What the company owes, approved but not yet paid. */
export const toPay = (expenses: Expense[]) =>
  cents(expenses.filter((e) => e.status === "approved").reduce((sum, e) => sum + e.reimbursed, 0))

/** A few expenses already in flight, so the approval scenarios start somewhere real. */
export const seed: Expense[] = [
  { id: 1, owner: "lea", description: "Client lunch in Lyon", category: "meal", date: "2026-11-20", claimed: 68, reimbursed: 68, status: "waiting-manager", approvals: [] },
  { id: 2, owner: "lea", description: "Hotel for the Paris summit", category: "hotel", date: "2026-11-18", claimed: 340, reimbursed: 300, status: "waiting-manager", approvals: [] },
  { id: 3, owner: "marc", description: "Train Paris–Lyon", category: "train", date: "2026-11-24", claimed: 112, reimbursed: 112, status: "waiting-manager", approvals: [] },
  { id: 4, owner: "lea", description: "Conference in London", category: "other", date: "2026-11-10", claimed: 1287, reimbursed: 1287, status: "waiting-manager", approvals: [] },
  { id: 5, owner: "lea", description: "Taxi to the airport", category: "other", date: "2026-11-09", claimed: 42, reimbursed: 42, status: "approved", approvals: [] },
]

/** The app's "today", fixed so the date rules are testable. Overridden with ?today=YYYY-MM-DD. */
export const today = () => new URLSearchParams(location.search).get("today") ?? "2026-11-30"

// ── The TLA+ model's view (spec/Expenses.tla) ────────────────────────────────

/** The model has seven slots: the five seeded expenses, then two new ones. */
export const MODEL_SLOTS = 7
const modelStatus: Record<Status, string> = {
  "waiting-manager": "waitingManager",
  "waiting-finance": "waitingFinance",
  approved: "approved",
  rejected: "rejected",
  paid: "paid",
}
export const band = (amount: number) => (amount <= AUTO_APPROVE_UP_TO ? "small" : amount <= FINANCE_ABOVE ? "medium" : "large")

/** The expenses as the model's `exp` variable, or null when there are more than the model holds. */
export function modelState(expenses: Expense[]) {
  if (expenses.length > MODEL_SLOTS) return null
  const exp = Array.from({ length: MODEL_SLOTS }, (_, i) => {
    const e = expenses.find((x) => x.id === i + 1)
    return e
      ? { owner: e.owner, band: band(e.reimbursed), status: modelStatus[e.status], approvals: e.approvals, paidBy: e.paidBy ?? "none" }
      : { owner: "none", band: "none", status: "none", approvals: [], paidBy: "none" }
  })
  return { exp }
}
