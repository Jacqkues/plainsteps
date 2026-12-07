Feature: Notes, over the data each scenario declares

  Every scenario starts from an empty back. Its data is in its Background and its own Givens,
  before the page opens.

  Background:
    Given the notes, newest first:
      | title              |
      | Groceries          |
      | Book the dentist   |
      | Ideas for the talk |

  Scenario: See my notes
    Given I am on "/"
    Then I see "Groceries"
    And I see "Showing 3 of 3 notes"

  Scenario: Signed in
    Given I am signed in as "Alice"
    And I am on "/"
    Then I see "Signed in as Alice"

  Scenario: Not signed in
    Given I am on "/"
    Then I see "Not signed in"

  Scenario: Search my notes
    Given I am on "/"
    When I type "dent" in "Search notes"
    Then I see "Book the dentist"
    And I don't see "Groceries"

  Scenario: Archive a note
    Given I am on "/"
    When I press "Archive Groceries"
    Then I don't see "Groceries"
    And I see "Showing 2 of 2 notes"

  Scenario: Only the first ten
    Given 9 more notes
    And I am on "/"
    Then I see "Showing 10 of 12 notes"
    And I see "Note 7"
    And I don't see "Note 8"

  # Data declared once the page is open can't change what it loaded: plainsteps refuses it.
  @fail
  Scenario: Data after the page opened
    Given I am on "/"
    And 1 more notes
