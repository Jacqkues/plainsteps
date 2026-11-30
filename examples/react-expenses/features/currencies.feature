Feature: Foreign currencies are converted at the month's rate

  Background:
    Given I am on "/"
    And I type "Books" in "Description"
    And I choose "Other" in "Category"
    And I set "Date" to "2026-11-27"

  Scenario: Dollars become euros
    When I choose "USD" in "Currency"
    And I set "Amount" to "100"
    Then I see "Rate: 1 USD = 0.92 €"
    And I see "Reimbursed: 92.00 €"

  Scenario: The receipt threshold is in euros: 27 dollars need none
    When I choose "USD" in "Currency"
    And I set "Amount" to "27"
    And I press "Submit expense"
    Then I see "Books was approved automatically."

  Scenario: But 22 pounds do
    When I choose "GBP" in "Currency"
    And I set "Amount" to "22"
    And I press "Submit expense"
    Then I see "A receipt is required above 25 €."
    And I see "Reimbursed: 25.74 €"
