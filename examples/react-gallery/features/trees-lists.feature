Feature: Trees and waterfalls

  Scenario: Tree, branch by branch
    Given I am on "/#tree"
    When I expand "components" in "Files"
    Then "components" is expanded in "Files"
    When I collapse "app" in "Files"
    Then "app" is collapsed in "Files"

  Scenario: Tree, all at once, then pick a file
    Given I am on "/#tree"
    When I expand all in "Files"
    Then "settings" is expanded in "Files"
    When I choose "layout.tsx" in "Files"
    Then "Files" is "layout.tsx"

  Scenario: Waterfall
    Given I am on "/#waterfall"
    When I choose "app.css" in "Network requests"
    Then "Network requests" is "app.css"
