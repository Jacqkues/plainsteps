Feature: Meals are reimbursed up to 25 € per guest

  Background:
    Given I am on "/"
    And I type "Team lunch" in "Description"
    And I choose "Meal" in "Category"
    And I set "Date" to "2026-11-26"

  Scenario Outline: The cap grows with the number of guests
    When I set "Amount" to "<amount>"
    And I set "Guests, you included" to "<guests>"
    Then I see "Policy cap: <cap>"
    And I see "Reimbursed: <reimbursed>"

    Examples:
      | amount | guests | cap     | reimbursed |
      | 22     | 1      | 25.00 € | 22.00 €    |
      | 40     | 1      | 25.00 € | 25.00 €    |
      | 68     | 3      | 75.00 € | 68.00 €    |
      | 90     | 3      | 75.00 € | 75.00 €    |

  Scenario: The part over the cap is the employee's
    When I set "Amount" to "40"
    Then I see "Over policy by 15.00 €"

  Scenario: A meal on a weekend needs a justification
    When I set "Date" to "2026-11-28"
    And I set "Amount" to "18"
    And I press "Submit expense"
    Then I see "A weekend meal needs a justification."
    When I type "Client visit on Saturday" in "Justification"
    And I press "Submit expense"
    Then I see "Team lunch was approved automatically."

  Scenario: A meal on a weekday needs none
    When I set "Amount" to "18"
    Then I don't see "Justification"
