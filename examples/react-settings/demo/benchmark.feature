Feature: The UI SDK agent benchmark, as a spec

  Scenario: Rename, invite, prune and tune notifications
    Given I am on "/"
    When I type "Atlas" in "Project name"
    And I choose "Internal" in "Visibility"
    And I press "Make admin" on "Priya Shah"
    And I press "Remove" on "Tom Becker"
    And I press "Remove"
    And I check "Email > Deploy failures"
    And I uncheck "Email > Weekly digest"
    And I press "Save settings"
    Then I see "Settings saved"
    And "Priya Shah" is "Admin"
    And I don't see "Tom Becker"
    And "Slack > Deploy failures" is checked
