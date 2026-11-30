Feature: Buttons

  Scenario: Button
    Given I am on "/#button"
    When I press "Button"
    Then "Button" is enabled

  Scenario: A button that remembers a preference
    Given I am on "/#preferences"
    When I press "Grid"
    Then "Grid" is enabled
