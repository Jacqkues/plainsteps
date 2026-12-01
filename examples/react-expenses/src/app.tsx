import { Button } from "@ui-sdk/react/button"
import { DateInput } from "@ui-sdk/react/date-input"
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { FileInput, FileInputItem, FileInputList, FileInputTrigger } from "@ui-sdk/react/file-input"
import { Input } from "@ui-sdk/react/input"
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu"
import { NumberInput, NumberInputControl, NumberInputGroup } from "@ui-sdk/react/number-input"
import { Radio, RadioGroup, RadioIndicator } from "@ui-sdk/react/radio"
import { Select, SelectContent, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@ui-sdk/react/select"
import { Textarea } from "@ui-sdk/react/textarea"
import { observe } from "plainsteps/expose"
import * as React from "react"
import {
  approve,
  band,
  cap,
  categories,
  cities,
  claimed,
  currencies,
  emptyDraft,
  euros,
  firstStatus,
  isWeekend,
  pay,
  paysOut,
  people,
  person,
  powers,
  problems,
  rates,
  reimbursed,
  reject,
  seed,
  statusLabel,
  today,
  toPay,
  modelState,
  type Draft,
  type Expense,
} from "./policy"

/** Records a step of spec/Expenses.tla for plainsteps to check, in dev builds only. */
function record(action: string | null, params: Record<string, unknown> | undefined, expenses: Expense[]) {
  const state = modelState(expenses)
  if (import.meta.env.DEV && state) observe(action, params, state)
}

type Item = { value: string; label: string }

function Choice(props: { label: string; items: Item[]; value: string | null; onChange: (value: string) => void }) {
  return (
    <Select items={props.items} value={props.value} onValueChange={(value) => props.onChange(value as string)}>
      <div className="field">
        <SelectLabel>{props.label}</SelectLabel>
        <SelectTrigger className="trigger">
          <SelectValue placeholder="Choose…" />
        </SelectTrigger>
      </div>
      <SelectContent className="popup">
        {props.items.map((item) => (
          <SelectItem key={item.value} value={item.value} className="item">
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function Amount(props: { label: string; value: number | null; onChange: (value: number | null) => void; step?: number }) {
  return (
    <Field className="field">
      <NumberInput min={0} step={props.step ?? 1} value={props.value} onValueChange={props.onChange}>
        <FieldLabel>{props.label}</FieldLabel>
        <NumberInputGroup>
          <NumberInputControl />
        </NumberInputGroup>
      </NumberInput>
    </Field>
  )
}

export function App() {
  const [me, setMe] = React.useState("lea")
  const [draft, setDraft] = React.useState<Draft>(emptyDraft)
  const [formKey, setFormKey] = React.useState(0)
  const [tried, setTried] = React.useState(false)
  const [expenses, setExpenses] = React.useState<Expense[]>(seed)
  React.useEffect(() => record(null, undefined, seed), [])
  const [notice, setNotice] = React.useState<string | null>(null)
  const [rejecting, setRejecting] = React.useState<Expense | null>(null)
  const [reason, setReason] = React.useState("")
  const [rejectError, setRejectError] = React.useState<string | null>(null)

  const now = today()
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))
  const errors = problems(draft, now)
  const value = claimed(draft)
  const refund = reimbursed(draft)
  const limit = cap(draft)

  const replace = (action: string, result: Expense | string, done: (e: Expense) => string) => {
    if (typeof result === "string") return setNotice(result)
    const next = expenses.map((e) => (e.id === result.id ? result : e))
    setExpenses(next)
    record(action, { p: me, i: result.id }, next)
    setNotice(done(result))
  }

  const submit = () => {
    setTried(true)
    if (errors.length || refund === null || value === null || !draft.category || !draft.date) return
    const expense: Expense = {
      id: Math.max(0, ...expenses.map((e) => e.id)) + 1,
      owner: me,
      description: draft.description.trim(),
      category: draft.category,
      date: draft.date,
      claimed: value,
      reimbursed: refund,
      status: firstStatus(refund),
      approvals: [],
    }
    const next = [expense, ...expenses]
    setExpenses(next)
    record("Submit", { p: me, i: expense.id, b: band(refund) }, next)
    setNotice(
      expense.status === "approved"
        ? `${expense.description} was approved automatically.`
        : `${expense.description} was sent to ${statusLabel(expense).replace("Waiting for ", "")}.`,
    )
    setDraft(emptyDraft)
    setTried(false)
    setFormKey((k) => k + 1)
  }

  const onAction = (expense: Expense, action: string) => {
    if (action === "approve")
      replace("Approve", approve(expense, me), (e) =>
        e.status === "approved" ? `${e.description} is approved.` : `${e.description} now waits for finance.`,
      )
    if (action === "pay") replace("Pay", pay(expense, me), (e) => `${e.description} is paid.`)
    if (action === "reject") {
      setReason("")
      setRejectError(null)
      setRejecting(expense)
    }
  }

  const visible = expenses.filter(
    (e) => e.owner === me || paysOut(me) || person(e.owner).approver === me,
  )
  const mealOnWeekend = draft.category === "meal" && draft.date !== null && isWeekend(draft.date)

  return (
    <main className="app">
      <header className="row">
        <h1>Expenses</h1>
        <Choice
          label="Signed in as"
          items={people.map((p) => ({ value: p.id, label: `${p.name} (${p.role})` }))}
          value={me}
          onChange={(id) => {
            setMe(id)
            setNotice(null)
          }}
        />
      </header>

      {notice && (
        <p role="status" className="notice">
          {notice}
        </p>
      )}

      <div className="columns">
        <section className="screen" key={formKey} aria-label="New expense">
          <h2>New expense</h2>
          <Field className="field">
            <FieldLabel>Description</FieldLabel>
            <Input value={draft.description} onValueChange={(description) => set({ description })} />
          </Field>
          <Choice label="Category" items={categories} value={draft.category} onChange={(c) => set({ category: c as Draft["category"] })} />
          <Field className="field">
            <FieldLabel>Date</FieldLabel>
            <DateInput value={draft.date} onValueChange={(date) => set({ date })} />
          </Field>

          {draft.category === "mileage" ? (
            <>
              <Amount label="Distance in km" value={draft.km} onChange={(km) => set({ km })} />
              <Field className="field">
                <FieldLabel>Car power</FieldLabel>
                <RadioGroup value={draft.power} onValueChange={(power) => set({ power: power as Draft["power"] })} className="row">
                  {powers.map((p) => (
                    <label key={p.value} className="choice">
                      <Radio value={p.value} className="radio">
                        <RadioIndicator />
                      </Radio>
                      {p.label}
                    </label>
                  ))}
                </RadioGroup>
              </Field>
            </>
          ) : (
            <>
              <div className="row">
                <Amount label="Amount" step={0.01} value={draft.amount} onChange={(amount) => set({ amount })} />
                <Choice label="Currency" items={currencies} value={draft.currency} onChange={(c) => set({ currency: c as Draft["currency"] })} />
              </div>
              {draft.category === "meal" && (
                <Amount label="Guests, you included" value={draft.guests} onChange={(guests) => set({ guests: guests ?? 1 })} />
              )}
              {draft.category === "hotel" && (
                <div className="row">
                  <Choice label="City" items={cities} value={draft.city} onChange={(c) => set({ city: c as Draft["city"] })} />
                  <Amount label="Nights" value={draft.nights} onChange={(nights) => set({ nights: nights ?? 1 })} />
                </div>
              )}
              <FileInput onValueChange={(files) => set({ receipt: files.length > 0 })}>
                <FileInputTrigger className="button">Attach receipt</FileInputTrigger>
                <FileInputList aria-label="Receipt">
                  <FileInputItem>{({ file }) => <span>{file.name}</span>}</FileInputItem>
                </FileInputList>
              </FileInput>
            </>
          )}

          {mealOnWeekend && (
            <Field className="field">
              <FieldLabel>Justification</FieldLabel>
              <Textarea value={draft.justification} onValueChange={(justification) => set({ justification })} />
            </Field>
          )}

          <dl className="summary" aria-label="Summary">
            {draft.currency !== "EUR" && draft.category !== "mileage" && (
              <p>
                Rate: 1 {draft.currency} = {rates[draft.currency].toFixed(2)} €
              </p>
            )}
            {value !== null && <p>Claimed: {euros(value)}</p>}
            {limit !== null && <p>Policy cap: {euros(limit)}</p>}
            {refund !== null && value !== null && refund < value && <p>Over policy by {euros(value - refund)}</p>}
            {refund !== null && <p>Reimbursed: {euros(refund)}</p>}
          </dl>

          {tried && errors.length > 0 && (
            <ul role="alert" className="errors">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          <Button className="button" onClick={submit}>
            Submit expense
          </Button>
        </section>

        <section className="screen" aria-label="Expenses">
          <h2>{person(me).role === "employee" ? "My expenses" : "Expenses"}</h2>
          {paysOut(me) && <p>To pay: {euros(toPay(expenses))}</p>}
          <ul className="list">
            {visible.map((e) => (
              <li key={e.id} className="row">
                <span className="grow">{e.description}</span>
                <span>{e.date}</span>
                <span>{euros(e.reimbursed)}</span>
                <span>{statusLabel(e)}</span>
                {e.reason && <span>“{e.reason}”</span>}
                <Menu onAction={(action) => onAction(e, action as string)}>
                  <MenuTrigger className="button" aria-label={`Actions for ${e.description}`}>
                    ⋯
                  </MenuTrigger>
                  <MenuContent className="popup">
                    <MenuItem value="approve" className="item">
                      Approve
                    </MenuItem>
                    <MenuItem value="reject" className="item">
                      Reject
                    </MenuItem>
                    <MenuItem value="pay" className="item">
                      Mark as paid
                    </MenuItem>
                  </MenuContent>
                </Menu>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <Dialog open={rejecting !== null} onOpenChange={(open) => !open && setRejecting(null)}>
        <DialogBackdrop className="backdrop" />
        <DialogContent className="dialog">
          <DialogTitle>Reject “{rejecting?.description}”</DialogTitle>
          <DialogDescription>The employee sees your reason.</DialogDescription>
          <Field className="field">
            <FieldLabel>Reason</FieldLabel>
            <Textarea value={reason} onValueChange={setReason} />
          </Field>
          {rejectError && (
            <p role="alert" className="errors">
              {rejectError}
            </p>
          )}
          <div className="row">
            <DialogClose className="button">Cancel</DialogClose>
            <Button
              className="button"
              onClick={() => {
                if (!rejecting) return
                const result = reject(rejecting, me, reason)
                if (typeof result === "string" && result.startsWith("A reason")) return setRejectError(result)
                setRejecting(null)
                replace("Reject", result, (e) => `${e.description} is rejected.`)
              }}
            >
              Confirm rejection
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </main>
  )
}
