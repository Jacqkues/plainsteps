Feature: Mileage follows the fiscal scale, by car power

  Background:
    Given I am on "/"
    And I type "Site visit" in "Description"
    And I choose "Mileage" in "Category"
    And I set "Date" to "2026-11-25"

  Scenario Outline: Kilometers times the rate of the car's power
    When I set "Distance in km" to "<km>"
    And I choose "<power>" in "Car power"
    Then I see "Reimbursed: <reimbursed>"

    Examples:
      | km  | power         | reimbursed |
      | 100 | 3 CV          | 52.90 €    |
      | 100 | 5 CV          | 63.60 €    |
      | 250 | 7 CV and more | 174.25 €   |

  Scenario: Mileage needs no receipt, and goes to the manager above 50 €
    When I set "Distance in km" to "120"
    And I choose "5 CV" in "Car power"
    And I press "Submit expense"
    Then I see "Site visit was sent to Marc Dubois."
    And "Site visit" is "Waiting for Marc Dubois"
