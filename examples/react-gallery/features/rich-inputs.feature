Feature: Files, tokens, panels and images

  Scenario: File input
    Given I am on "/#file-input"
    When I attach "report.pdf" to "Browse Files"
    Then "Browse Files" includes "report.pdf"
    When I remove the file "report.pdf" from "Browse Files"
    Then "Browse Files" does not include "report.pdf"

  Scenario: Token input
    Given I am on "/#token-input"
    When I insert "hello" in "Message"
    Then "Message" includes "hello"

  Scenario: Resizable panels
    Given I am on "/#resizable"
    When I set "Resize editor" to "30"
    Then "Resize editor" is "30"

  # UI SDK's example has no button to rotate or zoom, so these are actions a person can't take
  # here. When a spec can only be written with "I call", the screen is missing a control.
  @bridge
  Scenario: Image cropper, through the escape hatch
    Given I am on "/#image-cropper"
    When I choose "Square" in "Aspect ratio"
    And I call "rotate" on "Photo"
    And I call "setZoom" on "Photo" with "2"
    Then "Aspect ratio" is "Square"
