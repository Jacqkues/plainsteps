Feature: A Then never passes on a screen that is going away

  The page animates: @slow gives panels 400 ms transitions. Each scenario below must fail, and is
  tagged @fail so the suite turns red if it ever passes. packages/plainsteps/spec/RealStep.tla is
  the model that found these false passes: the bridge didn't wait for transitions, and settle()
  could return before a transition began.

  @fail @slow
  Scenario: The old tab's text doesn't count after switching
    Given I am on "/#tabs"
    When I press "Password"
    Then I see "Update your name"

  @fail @slow
  Scenario: A closed section's text doesn't count
    Given I am on "/#accordion"
    When I close "What are your shipping options?"
    Then I see "Every order ships with tracking"

  @slow
  Scenario: Through the transitions, the steps still see the settled page
    Given I am on "/#tabs"
    When I press "Password"
    Then I see "Choose a new password"
    And I don't see "Update your name"
    And "Settings" is "Password"
