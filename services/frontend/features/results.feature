Feature: Results

  Rule: RESULTS-1 Nothing is sent for a player who isn't signed in

    Someone who finishes today's daily and then signs in has today's result sent, but no earlier ones.

    Scenario: Playing without signing in
      Given a player who isn't signed in
      When they finish today's daily
      Then nothing is sent

    Scenario: Playing while signed in
      Given a player who is signed in
      When they finish today's daily
      Then today's result is sent

    Scenario: Signing in after playing
      Given a player who isn't signed in
      When they finish yesterday's daily
      And they finish today's daily
      And they sign in
      Then today's result is sent
      And nothing else is sent
