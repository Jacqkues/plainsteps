# language: fr
Fonctionnalité: Les mêmes steps, en français

  Scénario: Pagination et curseur
    Étant donné que je suis sur "/#pagination"
    Quand je vais à la page suivante de "Pagination"
    Alors la page de "Pagination" vaut "2"

  Scénario: Arbre
    Étant donné que je suis sur "/#tree"
    Quand je déplie "components" dans "Files"
    Alors "components" est déplié dans "Files"

  Scénario: Groupe de cases
    Étant donné que je suis sur "/#checkbox-group"
    Quand je coche tout dans "Toppings"
    Alors "Toppings" contient "Olives"
