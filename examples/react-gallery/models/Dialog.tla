------------------------------- MODULE Dialog -------------------------------
(* UI SDK's dialog as /#dialog shows it: the "Share" trigger opens "Share link".
   Actions are plainsteps' driver methods, with the step's arguments: Open("Share") is
   `When I open "Share"`. The state is the dialog's `open` in the bridge's snapshot. *)
VARIABLE open

Init == open = FALSE

Open(target) == ~open /\ open' = TRUE
Close(target) == open /\ open' = FALSE
Press(button) == open /\ open' = FALSE

Next ==
  \/ Open("Share")
  \/ \E t \in {"Share", "Share link"} : Close(t)
  \/ \E b \in {"Done", "Close"} : Press(b)

Spec == Init /\ [][Next]_open
TypeOK == open \in BOOLEAN
=============================================================================
