Feature: Player pages

  Rule: PLAYERS-1 A player's page is hidden until they turn it on

    Only the player can open a hidden page.

    Scenario: A new page is hidden
      Given ann has the username "otter"
      When a visitor opens the page of "otter"
      Then the answer is "no such player"
      And the answer is the same as for a username nobody has

    Scenario: Turned on and off again
      Given ann has the username "otter"
      When ann turns the page on
      And a visitor opens the page of "Otter"
      Then the answer is "ok"
      When ann turns the page off
      And a visitor opens the page of "otter"
      Then the answer is "no such player"

  Rule: PLAYERS-2 A page shows dailies and favourites, and nothing else

    Today's finished dailies, streaks, favourites, and played, best and average for each game.

    Scenario: What a page shows
      Given ann has the username "otter"
      And it is "11:00" UTC on 5 January
      And ann stars "letter-rip"
      And ann sends 3 guesses for the Letter Rip of 4 January
      And ann sends 5 guesses for the Letter Rip of 5 January
      When ann turns the page on
      And a visitor opens the page of "otter"
      Then the page holds only a username, favourites, whether it is on and the games
      And the page shows Letter Rip played 2 times, best 3, average 4 and a streak of 2
      And the page shows the favourite "letter-rip"
