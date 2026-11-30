Feature: Numbers, ranges and ratings

  Scenario: Slider
    Given I am on "/#slider"
    When I set "Volume" to "40"
    Then "Volume" is "40"

  Scenario: Number input, typed
    Given I am on "/#number-input"
    When I set "Quantity" to "7"
    Then "Quantity" is "7"

  Scenario: Number input, stepped
    Given I am on "/#number-input"
    When I increase "Quantity"
    And I increase "Quantity"
    And I decrease "Quantity"
    Then "Quantity" is "2"

  Scenario: Rating
    Given I am on "/#rating"
    When I set "Rating" to "4"
    Then "Rating" is "4"

  Scenario: Meter and progress are read, not changed
    Given I am on "/#meter"
    Then the value of "Storage used" is "68"
    And the max of "Storage used" is "100"
