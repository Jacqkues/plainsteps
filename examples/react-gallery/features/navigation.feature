Feature: Tabs, sections and pages

  Scenario: Tabs
    Given I am on "/#tabs"
    When I press "Password"
    Then "Settings" is "Password"

  Scenario: Accordion, section by section
    Given I am on "/#accordion"
    When I open "What is your return policy?"
    Then "What is your return policy?" is open
    When I close "What are your shipping options?"
    Then "What are your shipping options?" is closed

  Scenario: Accordion that holds one section at a time
    Given I am on "/#accordion"
    When I open "How can I reach support?"
    Then "How can I reach support?" is open
    And "What are your shipping options?" is closed

  Scenario: Collapsible
    Given I am on "/#collapsible"
    When I open "Order #4189"
    Then "Order #4189 3 items, $84.00" is open

  Scenario: Navigation menu
    Given I am on "/#navigation-menu"
    When I open "Components"
    Then "Main" is "Components"

  Scenario: Pagination
    Given I am on "/#pagination"
    When I go to the next page of "Pagination"
    Then the page of "Pagination" is "2"
    When I set the page of "Pagination" to "4"
    Then the page of "Pagination" is "4"
    When I go to the last page of "Pagination"
    Then the page of "Pagination" is "10"

  Scenario: Carousel
    Given I am on "/#carousel"
    When I go to the next slide of "Featured"
    Then the page of "Featured" is "2"

  # UI SDK's example has no play button, so a person can't start it: only the bridge can.
  @bridge
  Scenario: Carousel that plays
    Given I am on "/#carousel"
    When I play "Featured"
    Then "Featured" is playing
    When I pause "Featured"
    Then "Featured" is not playing
