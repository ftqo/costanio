package cosmetics

import (
	"errors"
	"testing"
)

// A retired set is refused to anyone who does not own it, and stays wearable
// and free of a second charge for anyone who does.
func TestRetiredItemsStayWithTheirOwners(t *testing.T) {
	const id = "pieces.cyclades"
	svc, led, st, uid := newSvc(t)
	if _, err := led.Grant(uid, 100_000, "grant", "test:seed"); err != nil {
		t.Fatal(err)
	}
	before, _ := led.Balance(uid)
	view := func() ItemView {
		t.Helper()
		items, err := svc.Catalog(uid)
		if err != nil {
			t.Fatal(err)
		}
		for _, v := range items {
			if v.ID == id {
				return v
			}
		}
		t.Fatalf("%s left the catalog", id)
		return ItemView{}
	}

	if err := svc.Purchase(uid, id); !errors.Is(err, ErrNotPurchasable) {
		t.Errorf("Purchase = %v, want ErrNotPurchasable", err)
	}
	if v := view(); !v.Retired || !v.Locked || v.Owned {
		t.Errorf("stranger sees %+v, want retired, locked and not owned", v)
	}

	if err := st.GrantEntitlement(uid, id, "purchase"); err != nil {
		t.Fatal(err)
	}
	if v := view(); v.Locked || !v.Owned {
		t.Errorf("owner sees %+v, want owned and not locked", v)
	}
	if err := svc.Equip(uid, "pieces", id); err != nil {
		t.Errorf("owner cannot equip: %v", err)
	}
	if err := svc.Purchase(uid, id); err != nil {
		t.Errorf("owner buying again = %v, want a no-op", err)
	}
	if after, _ := led.Balance(uid); after != before {
		t.Errorf("balance moved %d -> %d", before, after)
	}
}
