Feature: Components the app builds itself
  An app makes its own components with definePrimitive and Core's behaviors. Its specs use the
  same steps as for UI SDK's components: plainsteps reads what each component declares.

  Scenario: A mood picker whose action is called pick
    Given I am on "/#custom-mood"
    Then "Mood" is "Calm"
    When I choose "Tired" in "Mood"
    Then "Mood" is "Tired"
    And I see "Today you feel tired."

  Scenario: A ticket counter with its own buttons
    Given I am on "/#custom-tickets"
    Then the count of "Tickets" is "1"
    When I increase "Tickets"
    And I increase "Tickets"
    Then the count of "Tickets" is "3"
    And I see "3 tickets"
    When I decrease "Tickets"
    Then the count of "Tickets" is "2"

  Scenario: Setting a count directly
    Given I am on "/#custom-tickets"
    When I set the count of "Tickets" to "4"
    Then the count of "Tickets" is "4"
    And "One ticket more" is disabled

  Scenario: A popover made with createPopup
    Given I am on "/#custom-invite"
    Then "Invite" is closed
    When I open "Invite"
    Then "Invite" is open
    And I see "They get an email with a link."
    When I press "Done"
    Then "Invite" is closed

  Scenario: Moving a card to another column
    Given I am on "/#custom-board"
    Then "To do" includes "Fix login"
    When I move "Fix login" to "Done" in "Sprint board"
    Then "Done" includes "Fix login"
    And "To do" does not include "Fix login"

  Scenario: An app's own component checked against its ARIA pattern
    Given I am on "/#custom-mood"
    Then "Mood" follows the "radio group" pattern
    And "Mood" is "Calm"

  Scenario: UI SDK's own tabs, checked the same way
    Given I am on "/#tabs"
    Then "Settings" follows the "tabs" pattern
