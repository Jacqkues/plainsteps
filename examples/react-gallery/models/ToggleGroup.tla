----------------------------- MODULE ToggleGroup -----------------------------
(* UI SDK's toggle group as /#toggle-group shows it: "Text formatting", several pressed at once.
   Pressing a toggle flips it; the snapshot's `value` holds the pressed ones. *)
Toggles == [bold |-> "Bold", italic |-> "Italic", underline |-> "Underline"]
VARIABLE value

Init == value = {}

Press(name) ==
  \E v \in DOMAIN Toggles :
    /\ Toggles[v] = name
    /\ value' = IF v \in value THEN value \ {v} ELSE value \cup {v}

Next == \E v \in DOMAIN Toggles : Press(Toggles[v])

Spec == Init /\ [][Next]_value
OnlyToggles == value \subseteq DOMAIN Toggles
=============================================================================
