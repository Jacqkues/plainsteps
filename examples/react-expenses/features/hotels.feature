Feature: Hotels are reimbursed up to a cap per night, set by city

  Background:
    Given I am on "/"
    And I type "Hotel" in "Description"
    And I choose "Hotel" in "Category"
    And I set "Date" to "2026-11-23"

  Scenario Outline: Each city has its own cap
    When I choose "<city>" in "City"
    And I set "Nights" to "<nights>"
    And I set "Amount" to "<amount>"
    Then I see "Policy cap: <cap>"
    And I see "Reimbursed: <reimbursed>"

    Examples:
      | city      | nights | amount | cap      | reimbursed |
      | Paris     | 2      | 340    | 300.00 € | 300.00 €   |
      | Lyon      | 2      | 220    | 240.00 € | 220.00 €   |
      | Elsewhere | 3      | 330    | 300.00 € | 300.00 €   |

  Scenario: A hotel needs its city
    When I set "Amount" to "90"
    And I attach "folio.pdf" to "Attach receipt"
    And I press "Submit expense"
    Then I see "Choose the city of the hotel."
