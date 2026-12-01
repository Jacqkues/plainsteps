-------------------------------- MODULE Tabs --------------------------------
(* UI SDK's tabs as /#tabs shows them: "Settings", on Account first. A tab is pressed by its
   name, or chosen in the tab list. *)
Tabs == [account |-> "Account", password |-> "Password"]
VARIABLE value

Init == value = "account"

Press(name) == \E v \in DOMAIN Tabs : Tabs[v] = name /\ value' = v
Choose(list, option) == list = "Settings" /\ \E v \in DOMAIN Tabs : Tabs[v] = option /\ value' = v

Next == \E v \in DOMAIN Tabs : Press(Tabs[v]) \/ Choose("Settings", Tabs[v])

Spec == Init /\ [][Next]_value
OneTab == value \in DOMAIN Tabs
=============================================================================
