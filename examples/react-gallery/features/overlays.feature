Feature: Dialogs, popovers and menus

  Scenario: Dialog
    Given I am on "/#dialog"
    When I open "Share"
    Then "Share link" is open
    When I close "Share link"
    Then "Share" is closed

  Scenario: Alert dialog
    Given I am on "/#alert-dialog"
    When I open "Delete Project"
    Then "Delete this project?" is open

  Scenario: Popover
    Given I am on "/#popover"
    When I open "Share"
    Then "Share this document" is open

  Scenario: Drawer
    Given I am on "/#drawer"
    When I open "Open Drawer"
    Then "Move goal" is open

  # A drawer's snap points are where a person drags it to; plainsteps doesn't drag yet.
  @bridge
  Scenario: Drawer and its snap points
    Given I am on "/#drawer"
    When I open "Open Drawer"
    Then the snap point of "Move goal" is "content"

  Scenario: Menu
    Given I am on "/#menu"
    When I press "Settings" on "Open Menu"
    Then "Open Menu" is closed

  Scenario: Menubar
    Given I am on "/#menubar"
    When I press "New Document" on "File"
    Then "File" is closed

  Scenario: Hover card
    Given I am on "/#hover-card"
    When I open "@hollis"
    Then "@hollis" is open

  Scenario: Tooltip
    Given I am on "/#tooltip"
    When I close "Add to library"
    Then "Add to library" is closed

  @bridge
  Scenario: Trigger menu
    Given I am on "/#trigger-menu"
    When I open "Message"
    Then "Message" is open
