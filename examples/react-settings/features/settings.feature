Feature: Project settings

  Background:
    Given I am on "/"

  Scenario: Rename the project and make it internal
    When I type "Atlas" in "Project name"
    And I choose "Internal" in "Visibility"
    Then "Project name" is "Atlas"
    And "Visibility" is "Internal"

  Scenario: Manage members
    When I press "Make admin" on "Priya Shah"
    Then "Priya Shah" is "Admin"
    When I press "Remove" on "Tom Becker"
    Then I see "Remove Tom Becker?"
    When I press "Remove"
    Then I don't see "Tom Becker"

  Scenario: Tune email notifications, leave Slack alone
    When I check "Email > Deploy failures"
    And I uncheck "Weekly digest"
    Then "Email > Deploy failures" is checked
    And "Weekly digest" is not checked
    And "Slack > Deploy failures" is checked

  Scenario: Save
    When I type "Atlas" in "Project name"
    And I press "Save settings"
    Then I see "Settings saved"

  Scenario: Reach a switch behind a closed tab and a closed section
    When I uncheck "Weekly digest"
    Then "Notifications > Email > Weekly digest" is not checked
