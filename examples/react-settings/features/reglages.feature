# language: fr
Fonctionnalité: Réglages du projet, en français

  Scénario: Renommer le projet puis enregistrer
    Étant donné que je suis sur "/"
    Quand je saisis "Atlas" dans "Project name"
    Et je choisis "Public" dans "Visibility"
    Et je décoche "Notifications > Email > Mentions"
    Et j'appuie sur "Save settings"
    Alors "Visibility" vaut "Public"
    Et "Mentions" n'est pas cochée
    Et je vois "Settings saved"
