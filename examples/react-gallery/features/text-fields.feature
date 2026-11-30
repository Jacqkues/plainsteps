Feature: Text fields

  Scenario: Input
    Given I am on "/#input"
    When I type "acme.dev" in "Website"
    Then "Website" is "acme.dev"

  Scenario: Field with its label
    Given I am on "/#field"
    When I type "ada" in "Username"
    Then "Username" is "ada"

  Scenario: Textarea
    Given I am on "/#textarea"
    When I type "Hello there" in "Message"
    Then "Message" is "Hello there"

  Scenario: Clear a field
    Given I am on "/#input"
    When I clear "Website"
    Then "Website" is ""

  Scenario: Password, typed and shown
    Given I am on "/#password-input"
    When I type "hunter22" in "Password"
    And I set the visible of "Password" to "true"
    Then the visible of "Password" is "true"

  @bridge
  Scenario: One-time code
    Given I am on "/#otp-input"
    When I type "123456" in "Verification code"
    Then the value of "Verification code" is "[redacted]"
