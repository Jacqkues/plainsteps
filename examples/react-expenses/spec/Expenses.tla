---------------------------- MODULE Expenses ----------------------------
(* The approval flow of examples/react-expenses, as src/policy.ts implements it.
   Amounts are abstracted into the three bands the policy routes on:
   small (up to 50 EUR), medium (up to 1,000 EUR) and large (above). *)
EXTENDS Naturals, FiniteSets

People   == {"lea", "marc", "sofia", "nadia"}
Role     == [lea |-> "employee", marc |-> "manager", sofia |-> "finance", nadia |-> "cfo"]
Manager  == [lea |-> "marc", marc |-> "sofia", sofia |-> "marc", nadia |-> "marc"]
Bands    == {"small", "medium", "large"}
Slots    == 1..7
Waiting  == {"waitingManager", "waitingFinance"}

None == [owner |-> "none", band |-> "none", status |-> "none", approvals |-> {}, paidBy |-> "none"]
E(o, b, s, a) == [owner |-> o, band |-> b, status |-> s, approvals |-> a, paidBy |-> "none"]

\* The expenses the app starts with (src/policy.ts, seed), then two free slots.
Seed == <<E("lea", "medium", "waitingManager", {}),
          E("lea", "medium", "waitingManager", {}),
          E("marc", "medium", "waitingManager", {}),
          E("lea", "large", "waitingManager", {}),
          E("lea", "small", "approved", {}),
          None, None>>

VARIABLE exp

Init == exp = Seed

\* Who must act on an expense now: policy.ts, approverOf.
\* Finance approves second: Sofia, or the CFO when Sofia owns the expense or approved it already.
FinanceApprover(i) == IF "sofia" \in {exp[i].owner} \cup exp[i].approvals THEN "nadia" ELSE "sofia"
ApproverOf(i) == IF exp[i].status = "waitingManager" THEN Manager[exp[i].owner] ELSE FinanceApprover(i)

\* A new expense takes the first free slot, as the app numbers them in order.
Submit(p, i, b) ==
  /\ exp[i].status = "none"
  /\ \A j \in 1..(i - 1) : exp[j].status # "none"
  /\ exp' = [exp EXCEPT ![i] = E(p, b, IF b = "small" THEN "approved" ELSE "waitingManager", {})]

Approve(p, i) ==
  /\ exp[i].status \in Waiting
  /\ exp[i].owner # p
  /\ ApproverOf(i) = p
  /\ LET e == exp[i]
         next == IF e.status = "waitingManager" /\ e.band = "large" THEN "waitingFinance" ELSE "approved"
     IN exp' = [exp EXCEPT ![i] = E(e.owner, e.band, next, e.approvals \cup {p})]

Reject(p, i) ==
  /\ exp[i].status \in Waiting
  /\ exp[i].owner # p
  /\ ApproverOf(i) = p
  /\ exp' = [exp EXCEPT ![i].status = "rejected"]

Pay(p, i) ==
  /\ Role[p] \in {"finance", "cfo"}
  /\ exp[i].owner # p
  /\ exp[i].status = "approved"
  /\ exp' = [exp EXCEPT ![i].status = "paid", ![i].paidBy = p]

Next ==
  \/ \E p \in People, i \in Slots, b \in Bands : Submit(p, i, b)
  \/ \E p \in People, i \in Slots : Approve(p, i) \/ Reject(p, i) \/ Pay(p, i)

Spec == Init /\ [][Next]_exp

\* ---- What the business wants to hold in every reachable state ----

TypeOK == \A i \in Slots : exp[i].status \in Waiting \cup {"none", "approved", "rejected", "paid"}

\* Nobody approves their own expense.
NoSelfApproval == \A i \in Slots : exp[i].owner \notin exp[i].approvals

\* Above 1,000 EUR, two different people approved it before it counts.
FourEyes == \A i \in Slots :
  exp[i].band = "large" /\ exp[i].status \in {"approved", "paid"} => Cardinality(exp[i].approvals) >= 2

\* Nobody pays their own expense.
NoSelfPayment == \A i \in Slots : exp[i].status = "paid" => exp[i].paidBy # exp[i].owner

\* Every expense that waits has someone who is allowed to act on it.
NeverStuck == \A i \in Slots : exp[i].status \in Waiting => ApproverOf(i) # exp[i].owner
=============================================================================
