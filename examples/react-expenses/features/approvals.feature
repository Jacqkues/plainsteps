Feature: Who approves what

  Up to 50 € an expense is approved on its own. Above, the employee's manager approves it,
  and above 1,000 € finance approves it too. Nobody approves or pays their own expense, and
  above 1,000 € two different people approve. The TLA+ model in spec/Expenses.tla checks
  these rules in every reachable state, and every run below against the model.

  Background:
    Given I am on "/"

  Scenario: A manager approves their team's expense
    When I choose "Marc Dubois (manager)" in "Signed in as"
    And I press "Approve" on "Client lunch in Lyon"
    Then I see "Client lunch in Lyon is approved."
    And "Client lunch in Lyon" is "Approved"

  Scenario: Above 1,000 €, finance approves after the manager
    When I choose "Marc Dubois (manager)" in "Signed in as"
    And I press "Approve" on "Conference in London"
    Then I see "Conference in London now waits for finance."
    When I choose "Sofia Rossi (finance)" in "Signed in as"
    And I press "Approve" on "Conference in London"
    Then "Conference in London" is "Approved"
    And I see "To pay: 1329.00 €"

  Scenario: Nobody approves their own expense
    When I choose "Marc Dubois (manager)" in "Signed in as"
    And I press "Approve" on "Train Paris–Lyon"
    Then I see "You can't approve your own expense."
    And "Train Paris–Lyon" is "Waiting for Sofia Rossi"

  Scenario: Only the approver of the moment approves
    When I choose "Sofia Rossi (finance)" in "Signed in as"
    And I press "Approve" on "Client lunch in Lyon"
    Then I see "Only Marc Dubois can approve this expense now."

  Scenario: A rejection needs a reason, and the employee reads it
    When I choose "Marc Dubois (manager)" in "Signed in as"
    And I press "Reject" on "Hotel for the Paris summit"
    And I press "Confirm rejection"
    Then I see "A reason is required to reject an expense."
    When I type "Two nights were booked, one was used" in "Reason"
    And I press "Confirm rejection"
    Then I see "Hotel for the Paris summit is rejected."
    When I choose "Léa Martin (employee)" in "Signed in as"
    Then "Hotel for the Paris summit" is "Rejected"
    And I see "Two nights were booked, one was used"

  Scenario: Finance pays only what is approved
    When I choose "Sofia Rossi (finance)" in "Signed in as"
    And I press "Mark as paid" on "Client lunch in Lyon"
    Then I see "Only an approved expense can be paid."
    When I press "Mark as paid" on "Taxi to the airport"
    Then I see "Taxi to the airport is paid."
    And I see "To pay: 0.00 €"

  Scenario: From the claim to the payment
    When I type "Hotel in Lyon" in "Description"
    And I choose "Hotel" in "Category"
    And I set "Date" to "2026-11-23"
    And I choose "Lyon" in "City"
    And I set "Nights" to "2"
    And I set "Amount" to "260"
    And I attach "folio.pdf" to "Attach receipt"
    And I press "Submit expense"
    Then I see "Hotel in Lyon was sent to Marc Dubois."
    When I choose "Marc Dubois (manager)" in "Signed in as"
    And I press "Approve" on "Hotel in Lyon"
    And I choose "Sofia Rossi (finance)" in "Signed in as"
    Then I see "To pay: 282.00 €"
    When I press "Mark as paid" on "Hotel in Lyon"
    Then I see "To pay: 42.00 €"
    When I choose "Léa Martin (employee)" in "Signed in as"
    Then "Hotel in Lyon" is "Paid"

  # Found by the model check: Sofia's own expense above 1,000 € waited for Sofia forever.
  Scenario: Finance's own expense above 1,000 € goes to the CFO
    When I choose "Sofia Rossi (finance)" in "Signed in as"
    And I type "Audit trip" in "Description"
    And I choose "Other" in "Category"
    And I set "Date" to "2026-11-25"
    And I set "Amount" to "1200"
    And I attach "invoice.pdf" to "Attach receipt"
    And I press "Submit expense"
    Then I see "Audit trip was sent to Marc Dubois."
    When I choose "Marc Dubois (manager)" in "Signed in as"
    And I press "Approve" on "Audit trip"
    Then "Audit trip" is "Waiting for Nadia Benali"
    When I choose "Nadia Benali (cfo)" in "Signed in as"
    And I press "Approve" on "Audit trip"
    Then "Audit trip" is "Approved"

  # Found by the model check: Sofia approved Marc's expense as his manager, then again as finance.
  Scenario: Above 1,000 €, the same person never approves twice
    When I choose "Marc Dubois (manager)" in "Signed in as"
    And I type "Team offsite" in "Description"
    And I choose "Other" in "Category"
    And I set "Date" to "2026-11-25"
    And I set "Amount" to "1500"
    And I attach "venue.pdf" to "Attach receipt"
    And I press "Submit expense"
    And I choose "Sofia Rossi (finance)" in "Signed in as"
    And I press "Approve" on "Team offsite"
    Then "Team offsite" is "Waiting for Nadia Benali"
    When I press "Approve" on "Team offsite"
    Then I see "Only Nadia Benali can approve this expense now."

  Scenario: Nobody pays their own expense
    When I choose "Sofia Rossi (finance)" in "Signed in as"
    And I type "Parking" in "Description"
    And I choose "Other" in "Category"
    And I set "Date" to "2026-11-25"
    And I set "Amount" to "12"
    And I press "Submit expense"
    And I press "Mark as paid" on "Parking"
    Then I see "You can't pay your own expense."
    When I choose "Nadia Benali (cfo)" in "Signed in as"
    And I press "Mark as paid" on "Parking"
    Then "Parking" is "Paid"
