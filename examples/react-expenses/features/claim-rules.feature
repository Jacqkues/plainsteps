Feature: What every claim needs

  Background:
    Given I am on "/"

  Scenario: An empty claim says everything it misses
    When I press "Submit expense"
    Then I see "Add a description."
    And I see "Choose a category."
    And I see "Add the date of the expense."

  Scenario: A receipt above 25 €
    When I type "Printer ink" in "Description"
    And I choose "Other" in "Category"
    And I set "Date" to "2026-11-25"
    And I set "Amount" to "30"
    And I press "Submit expense"
    Then I see "A receipt is required above 25 €."
    When I attach "ink.pdf" to "Attach receipt"
    And I press "Submit expense"
    Then I see "Printer ink was approved automatically."
    And "Printer ink" is "Approved"

  Scenario: No expense from the future
    When I set "Date" to "2026-12-02"
    And I press "Submit expense"
    Then I see "The date can't be in the future."

  Scenario Outline: Up to 90 days back
    When I set "Date" to "<date>"
    And I press "Submit expense"
    Then I <verdict> "Expenses older than 90 days can't be claimed."

    Examples:
      | date       | verdict   |
      | 2026-09-01 | don't see |
      | 2026-08-31 | see       |
