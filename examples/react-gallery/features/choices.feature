Feature: Choices

  Scenario: Select
    Given I am on "/#select"
    When I choose "Admin" in "Role"
    Then "Role" is "Admin"

  Scenario: Radio group
    Given I am on "/#radio"
    When I choose "Express" in "Shipping speed"
    Then "Shipping speed" is "Express"

  Scenario: Segmented control
    Given I am on "/#segmented-control"
    When I choose "Grid" in "View"
    Then "View" is "Grid"

  Scenario: Combobox, by the item's label
    Given I am on "/#combobox"
    When I choose "Next.js" in "Framework"
    Then "Framework" is "Next.js"

  Scenario: Autocomplete
    Given I am on "/#autocomplete"
    When I type "Mango" in "Favorite fruit"
    Then "Favorite fruit" is "Mango"

  Scenario: Listbox with several choices
    Given I am on "/#listbox"
    When I choose these in "Email me about":
      | Comments |
      | Billing  |
    Then "Email me about" is "Comments, Billing"
    When I also choose "Reactions" in "Email me about"
    Then "Email me about" includes "Reactions"
    And "Email me about" does not include "Mentions"

  Scenario: Listbox, all at once
    Given I am on "/#listbox"
    When I check all in "Email me about"
    Then "Email me about" includes "New sign-ins"

  Scenario: Command palette, searching
    Given I am on "/#command"
    When I type "calc" in "Search commands"
    Then I see "Calculator"
    And I don't see "Billing"

  Scenario: Command palette, choosing
    Given I am on "/#command"
    When I choose "Profile" in "Search commands"
    Then "Search commands" is "Profile"
