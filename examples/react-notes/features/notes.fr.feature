# language: fr
Fonctionnalité: Les notes, en français

  Contexte:
    Étant donné les notes :
      | titre            |
      | Groceries        |
      | Book the dentist |

  Scénario: Connectée, avec ses notes
    Étant donné que je suis connectée en tant que "Alice"
    Et 2 autres notes
    Et que je suis sur "/"
    Alors je vois "Signed in as Alice"
    Et je vois "Showing 4 of 4 notes"
    Et je vois "Note 2"
