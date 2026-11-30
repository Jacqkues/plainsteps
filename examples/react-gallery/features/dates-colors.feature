Feature: Dates, times and colors

  Scenario: Date input
    Given I am on "/#date-input"
    When I set "Start date" to "2026-12-01"
    Then "Start date" is "2026-12-01"

  Scenario: Time input
    Given I am on "/#time-input"
    When I set "Meeting time" to "14:15"
    Then "Meeting time" is "14:15"

  Scenario: Date picker
    Given I am on "/#date-picker"
    When I set "Due date" to "2026-11-20"
    Then "Due date" is "2026-11-20"

  @bridge
  Scenario: Date picker, month by month
    Given I am on "/#date-picker"
    When I go to the next month of "Due date"
    Then the month of "Due date" is "2026-11"

  Scenario: Calendar
    Given I am on "/#calendar"
    When I set "October 2026" to "2026-10-20"
    Then the value of "October 2026" is "2026-10-20"

  @bridge
  Scenario: Calendar, straight to a month
    Given I am on "/#calendar"
    When I set the month of "October 2026" to "2027-01"
    Then the month of "January 2027" is "2027-01"

  Scenario: Color picker
    Given I am on "/#color-picker"
    When I set "Brand color" to "#ff0000"
    Then "Brand color" is "#ff0000"
