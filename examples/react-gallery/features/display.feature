Feature: Components you read

  Scenario: Avatar
    Given I am on "/#avatar"
    Then I see "shadcn"

  Scenario: Label names the radio group it sits on
    Given I am on "/#label"
    When I choose "Overnight" in "Shipping speed"
    Then "Shipping speed" is "Overnight"

  Scenario: Separator
    Given I am on "/#separator"
    Then I see "Hollis Grant"

  Scenario: Scroll area
    Given I am on "/#scroll-area"
    Then I see "v1.2.0-beta.50"

  Scenario: Timeline
    Given I am on "/#timeline"
    Then I see "Checks passed"

  Scenario: Progress
    Given I am on "/#progress"
    Then the value of "Exporting video" is "60"

  # The demo's trigger is a plain <button>, not a UI SDK component: the bridge can't see it.
  @real
  Scenario: Toast
    Given I am on "/#toast"
    When I press "Create Event"
    Then I see "Event created"
