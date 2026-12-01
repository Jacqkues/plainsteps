------------------------------- MODULE RealStep -------------------------------
(* How plainsteps runs a When step followed by a Then step, while the page animates.

   The When switches what the page shows from panel A to panel B, like a tab. UI SDK keeps the
   leaving panel on screen with data-ending-style until its transition ends, and marks the
   entering one with data-starting-style. React commits during the click, but UI SDK may set
   those attributes a frame later. After a step, the real driver waits until no element carries
   them (settle), and a Then polls the page until its check holds or the page is quiet.

   The property: a Then's verdict is the one it would give on the settled page. It never passes
   on a panel that is leaving, and never fails on one that is still arriving.

   The constants turn on the fixes, so the same spec checks the code before and after them. *)
EXTENDS Naturals

CONSTANTS
  WaitFrame,       \* settle first waits for a frame, so attributes set a frame late are seen
  SettleBridge,    \* the bridge driver settles after its act too
  IgnoreLeaving    \* "I see" doesn't count an element inside [data-ending-style] or [inert]

Drivers == {"bridge", "real"}
Panels  == {"A", "B"}
Checks  == [kind : {"see", "notSee"}, panel : Panels]

VARIABLES
  driver,     \* which driver runs the steps
  check,      \* the Then step: I see / I don't see the panel's text
  selected,   \* the panel the app has chosen
  shown,      \* panels on screen, as Playwright counts visible
  leaving,    \* panels with data-ending-style
  entering,   \* panels with data-starting-style
  pending,    \* the commit happened, the transition attributes are not set yet
  framed,     \* a frame has passed since the commit
  pc,         \* where the driver is: act, settle, check, done
  verdict

vars == <<driver, check, selected, shown, leaving, entering, pending, framed, pc, verdict>>

Init ==
  /\ driver \in Drivers
  /\ check \in Checks
  /\ selected = "A" /\ shown = {"A"}
  /\ leaving = {} /\ entering = {} /\ pending = FALSE /\ framed = TRUE
  /\ pc = "act" /\ verdict = "none"

Quiet == ~pending /\ leaving = {} /\ entering = {}

\* ---- The driver ----

\* The When step. React commits B during the click; it may animate or not.
Act ==
  /\ pc = "act"
  /\ \E animated \in BOOLEAN :
       /\ selected' = "B"
       /\ shown' = IF animated THEN {"A", "B"} ELSE {"B"}
       /\ pending' = animated
       /\ framed' = FALSE
  /\ pc' = IF driver = "real" \/ SettleBridge THEN "settle" ELSE "check"
  /\ UNCHANGED <<driver, check, leaving, entering, verdict>>

\* settle(): waits until no [data-starting-style], [data-ending-style] is left.
Settle ==
  /\ pc = "settle"
  /\ leaving = {} /\ entering = {}
  /\ WaitFrame => framed
  /\ pc' = "check"
  /\ UNCHANGED <<driver, check, selected, shown, leaving, entering, pending, framed, verdict>>

Visible(p) == p \in shown /\ (IgnoreLeaving => p \notin leaving)
Holds == IF check.kind = "see" THEN Visible(check.panel) ELSE ~Visible(check.panel)

\* The Then step polls: it passes the first time its check holds.
Pass ==
  /\ pc = "check" /\ Holds
  /\ pc' = "done" /\ verdict' = "pass"
  /\ UNCHANGED <<driver, check, selected, shown, leaving, entering, pending, framed>>

\* It fails once the page is quiet and the check still doesn't hold (the timeout outlasts transitions).
Fail ==
  /\ pc = "check" /\ Quiet /\ ~Holds
  /\ pc' = "done" /\ verdict' = "fail"
  /\ UNCHANGED <<driver, check, selected, shown, leaving, entering, pending, framed>>

\* ---- The page ----

\* UI SDK marks the transition, within the frame after the commit.
Mark ==
  /\ pending
  /\ pending' = FALSE /\ leaving' = shown \ {selected} /\ entering' = {selected}
  /\ UNCHANGED <<driver, check, selected, shown, framed, pc, verdict>>

Frame ==
  /\ ~pending /\ ~framed
  /\ framed' = TRUE
  /\ UNCHANGED <<driver, check, selected, shown, leaving, entering, pending, pc, verdict>>

Entered ==
  /\ entering # {} /\ entering' = {}
  /\ UNCHANGED <<driver, check, selected, shown, leaving, pending, framed, pc, verdict>>

Left ==
  /\ leaving # {}
  /\ shown' = shown \ leaving /\ leaving' = {}
  /\ UNCHANGED <<driver, check, selected, entering, pending, framed, pc, verdict>>

Next == Act \/ Settle \/ Pass \/ Fail \/ Mark \/ Frame \/ Entered \/ Left

Spec == Init /\ [][Next]_vars

\* ---- What must hold ----

\* On the settled page only the selected panel shows.
Truth == IF check.kind = "see" THEN check.panel = selected ELSE check.panel # selected

\* A finished Then said what the settled page says.
SoundVerdict == pc = "done" => (verdict = "pass" <=> Truth)
===============================================================================
