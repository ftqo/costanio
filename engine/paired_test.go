package engine

import (
	"errors"
	"testing"

	"github.com/ftqo/costan.io/engine/board"
)

// pairedGame is a game of the given size through setup, with the turn mode set.
func pairedGame(t *testing.T, players int, mode string, seed uint64) (*State, []Event) {
	t.Helper()
	events, err := New(GameConfig{Players: players, TurnMode: mode}, SeedsFrom(seed))
	if err != nil {
		t.Fatal(err)
	}
	s := Empty()
	for _, e := range events {
		if err := Apply(s, e); err != nil {
			t.Fatal(err)
		}
	}
	log := append([]Event(nil), events...)
	for s.Phase == PhaseSetup {
		p := s.Cur
		v := findSettlementSpot(s)
		log = append(log, step(t, s, Command{Player: p, Type: CmdPlaceSettlement, Data: mustJSON(t, map[string]any{"v": v})})...)
		e := roadFor(s, v)
		log = append(log, step(t, s, Command{Player: p, Type: CmdPlaceRoad, Data: mustJSON(t, map[string]any{"e": e})})...)
	}
	return s, log
}

// playTurn rolls (on a lead turn), settles any 7 and ends the turn, returning
// the events.
func playTurn(t *testing.T, s *State) []Event {
	t.Helper()
	var log []Event
	if !s.Rolled {
		log = append(log, step(t, s, Command{Player: s.Cur, Type: CmdRollDice})...)
		settleRoll(t, s, func(evs []Event) { log = append(log, evs...) })
	}
	return append(log, step(t, s, Command{Player: s.Cur, Type: CmdEndTurn})...)
}

// The paired-player rule's order at five and six seats, the published "third
// player to the left", and its half-table extension beyond: lead, paired seat,
// then the lead's left neighbour leads.
func TestPairedTurnOrder(t *testing.T) {
	for _, tc := range []struct {
		players int
		want    []PlayerID // cur after each end_turn, starting from lead 0
		paired  []bool
	}{
		{5, []PlayerID{3, 1, 4, 2, 0, 3, 1, 4, 2, 0}, []bool{true, false, true, false, true, false, true, false, true, false}},
		{6, []PlayerID{3, 1, 4, 2, 5, 3, 0}, []bool{true, false, true, false, true, false, true}},
		{8, []PlayerID{4, 1, 5, 2}, []bool{true, false, true, false}},
		{9, []PlayerID{5, 1, 6, 2}, []bool{true, false, true, false}},
	} {
		s, _ := pairedGame(t, tc.players, TurnModePaired, 7)
		if s.Cur != 0 || s.PairedTurn {
			t.Fatalf("%dp: play opens on cur=%d paired=%v, want the lead seat 0", tc.players, s.Cur, s.PairedTurn)
		}
		for i := range tc.want {
			// The paired seat inherits its lead's roll: no roll command of its own.
			if s.PairedTurn {
				if !s.Rolled {
					t.Fatalf("%dp turn %d: paired turn started unrolled", tc.players, i)
				}
				if _, err := Decide(s, Command{Player: s.Cur, Type: CmdRollDice}); !errors.Is(err, ErrAlreadyRolled) {
					t.Fatalf("%dp turn %d: paired seat rolled: %v", tc.players, i, err)
				}
			}
			playTurn(t, s)
			if s.Cur != tc.want[i] || s.PairedTurn != tc.paired[i] {
				t.Fatalf("%dp after end_turn %d: cur=%d paired=%v, want cur=%d paired=%v",
					tc.players, i, s.Cur, s.PairedTurn, tc.want[i], tc.paired[i])
			}
		}
	}
}

// Below five seats, and in any game logged before the rule (no turn_mode), the
// order stays plain seat order, so old logs replay as they were played.
func TestPairedTurnsOffKeepsSeatOrder(t *testing.T) {
	for _, tc := range []struct {
		players int
		mode    string
	}{{4, TurnModePaired}, {6, ""}} {
		s, _ := pairedGame(t, tc.players, tc.mode, 7)
		for i := 1; i <= 2*tc.players; i++ {
			playTurn(t, s)
			if want := PlayerID(i % tc.players); s.Cur != want || s.PairedTurn {
				t.Fatalf("%dp mode %q end_turn %d: cur=%d paired=%v, want %d sequential",
					tc.players, tc.mode, i, s.Cur, s.PairedTurn, want)
			}
		}
	}
}

// The paired seat may trade with the bank, but not offer to other players.
func TestPairedTurnNoPlayerTrade(t *testing.T) {
	s, _ := pairedGame(t, 6, TurnModePaired, 11)
	playTurn(t, s)
	if !s.PairedTurn {
		t.Fatal("want a paired turn")
	}
	p := s.Cur
	s.Players[p].Hand = Hand{0, 4, 1, 0, 0, 0}
	s.Bank[board.Wood] -= 3 // conserve: the hand above came from the bank
	var give, want Hand
	give[board.Wood] = 1
	want[board.Brick] = 1
	offer := Command{Player: p, Type: CmdOfferTrade, Data: mustJSON(t, TradeOfferedData{Player: p, Give: give, Want: want})}
	if _, err := Decide(s, offer); !errors.Is(err, ErrPairedNoTrade) {
		t.Fatalf("offer on a paired turn: %v, want ErrPairedNoTrade", err)
	}
	step(t, s, Command{Player: p, Type: CmdBankTrade, Data: mustJSON(t, map[string]any{"give": board.Wood, "get": board.Brick})})

	// The lead after it may offer again.
	playTurn(t, s)
	if s.PairedTurn {
		t.Fatal("want a lead turn")
	}
	step(t, s, Command{Player: s.Cur, Type: CmdRollDice})
	settleRoll(t, s, nil)
	if _, err := Decide(s, Command{Player: s.Cur, Type: CmdOfferTrade, Data: mustJSON(t, TradeOfferedData{Player: s.Cur, Give: Hand{}, Want: want})}); errors.Is(err, ErrPairedNoTrade) {
		t.Fatal("a lead turn refused an offer as paired")
	}
}

// A development card bought on a lead turn is playable on the same seat's next
// turn, which is its paired turn, and the one-card-a-turn allowance is fresh
// there.
func TestPairedTurnDevCardUnlocks(t *testing.T) {
	s, _ := pairedGame(t, 5, TurnModePaired, 3)
	// Seat 3 is paired with lead 0; give it a card bought "on an earlier turn".
	s.Players[3].NewDevCards[DevKnight]++
	s.DevDeck[DevKnight]--
	playTurn(t, s) // lead 0 ends; seat 3's paired turn starts
	if s.Cur != 3 || !s.PairedTurn {
		t.Fatalf("cur=%d paired=%v, want seat 3 paired", s.Cur, s.PairedTurn)
	}
	if s.Players[3].DevCards[DevKnight] != 1 || s.PlayedDevThisTurn {
		t.Fatalf("knight not unlocked on the paired turn: %+v played=%v", s.Players[3].DevCards, s.PlayedDevThisTurn)
	}
}

// replay(log) == live state across paired turns: the log alone decides the
// order, with no seat arithmetic left to the fold.
func TestPairedTurnReplay(t *testing.T) {
	s, log := pairedGame(t, 6, TurnModePaired, 5)
	for range 14 {
		log = append(log, playTurn(t, s)...)
	}
	r := Empty()
	for _, e := range log {
		if err := Apply(r, e); err != nil {
			t.Fatal(err)
		}
	}
	if r.Cur != s.Cur || r.PairedTurn != s.PairedTurn || r.Rolled != s.Rolled || r.TurnsCompleted != s.TurnsCompleted {
		t.Fatalf("replay cur=%d paired=%v rolled=%v turns=%d, live cur=%d paired=%v rolled=%v turns=%d",
			r.Cur, r.PairedTurn, r.Rolled, r.TurnsCompleted, s.Cur, s.PairedTurn, s.Rolled, s.TurnsCompleted)
	}
}
