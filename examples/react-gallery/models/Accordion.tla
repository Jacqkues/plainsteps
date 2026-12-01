------------------------------ MODULE Accordion ------------------------------
(* UI SDK's accordion as /#accordion shows it: one section open at a time, shipping first.
   Steps name a section by its trigger's text; the snapshot's `value` holds item values. *)
Items == [shipping |-> "What are your shipping options?",
          returns  |-> "What is your return policy?",
          support  |-> "How can I reach support?"]
VARIABLE value

Init == value = {"shipping"}

Open(label) == \E v \in DOMAIN Items : Items[v] = label /\ v \notin value /\ value' = {v}
Close(label) == \E v \in DOMAIN Items : Items[v] = label /\ v \in value /\ value' = value \ {v}

Next == \E v \in DOMAIN Items : Open(Items[v]) \/ Close(Items[v])

Spec == Init /\ [][Next]_value
AtMostOneOpen == value \subseteq DOMAIN Items /\ \A a, b \in value : a = b
=============================================================================
