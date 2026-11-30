Feature: Checkboxes, switches and toggles

  Scenario: Checkbox
    Given I am on "/#checkbox"
    When I check "Accept terms and conditions"
    Then "Accept terms and conditions" is checked

  Scenario: Switch
    Given I am on "/#switch"
    When I check "Airplane mode"
    Then "Airplane mode" is checked
    When I uncheck "Airplane mode"
    Then "Airplane mode" is not checked

  Scenario: Checkbox group, one by one
    Given I am on "/#checkbox-group"
    When I check "Olives"
    And I uncheck "Cheese"
    Then "Olives" is checked
    And "Cheese" is not checked

  Scenario: Checkbox group, as a group
    Given I am on "/#checkbox-group"
    When I check "Peppers" in "Toppings"
    Then "Toppings" includes "Peppers"
    When I check all in "Toppings"
    Then "Toppings" is "Cheese, Mushrooms, Olives, Peppers"
    When I uncheck all in "Toppings"
    Then "Cheese" is not checked

  Scenario: Toggle
    Given I am on "/#toggle"
    When I press "Star"
    Then "Star" is pressed

  Scenario: Toggle group
    Given I am on "/#toggle-group"
    When I press "Bold"
    And I press "Italic"
    Then "Bold" is pressed
    And "Text formatting" includes "Italic"
    When I press "Bold"
    Then "Bold" is not pressed

  Scenario: Toolbar
    Given I am on "/#toolbar"
    When I press "Underline"
    Then "Underline" is pressed
