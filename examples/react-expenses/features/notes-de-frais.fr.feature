# language: fr
Fonctionnalité: Notes de frais, écrites en français

  Scénario: Un repas d'affaires à trois, au-dessus du plafond
    Étant donné que je suis sur "/"
    Quand je saisis "Déjeuner client" dans "Description"
    Et je choisis "Meal" dans "Category"
    Et je règle "Date" sur "2026-11-26"
    Et je règle "Amount" sur "90"
    Et je règle "Guests, you included" sur "3"
    Alors je vois "Over policy by 15.00 €"
    Quand je joins "addition.pdf" à "Attach receipt"
    Et j'appuie sur "Submit expense"
    Alors je vois "Déjeuner client was sent to Marc Dubois."
    Et "Déjeuner client" vaut "Waiting for Marc Dubois"
