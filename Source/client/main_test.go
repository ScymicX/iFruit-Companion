package main

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"
)

func TestEvents(t *testing.T) {
	p := 2
	v := View{Page: p, Rev: "x"}
	for i := 0; i < 12; i++ {
		b := Reply{Open: true, Events: []Event{{fmt.Sprint("client_act_", i), &p}}}
		if j, ok := action(b, v); !ok || j != i {
			t.Fatal(i)
		}
		b.Open = false
		if _, ok := action(b, v); ok {
			t.Fatal("closed")
		}
		b.Open = true
		v.Page = 1
		if _, ok := action(b, v); ok {
			t.Fatal("stale")
		}
		v.Page = 2
	}
}
func TestSession(t *testing.T) {
	for _, mode := range []string{"confirmed", "rejected", "unchanged"} {
		t.Run(mode, func(t *testing.T) { checkSession(t, mode) })
	}
}
func checkSession(t *testing.T, mode string) {
	predicted := make(chan struct{})
	responded := make(chan struct{})
	t.Chdir(t.TempDir())
	b := []byte(`{"rows":["toggle"],"pages":[["Lamp","Off"]]}`)
	os.WriteFile("layout.json", b, 0600)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var m M
		json.NewDecoder(r.Body).Decode(&m)
		if r.Header.Get("X-iFruit-Key") != "secret" || m["shape"] != "s" {
			t.Error("wrong config")
		}
		value := "Off"
		if m["action"] != nil {
			if m["rev"] != "r" || m["action"] != float64(0) {
				t.Error("bad action")
			}
			select {
			case <-predicted:
			case <-time.After(2 * time.Second):
				t.Error("no prediction before server response")
			}
			close(responded)
			if mode == "rejected" {
				http.Error(w, "rejected", 409)
				return
			}
			if mode == "confirmed" {
				value = "On"
			}
		}
		json.NewEncoder(w).Encode(M{"page": 0, "rev": "r", "texts": []string{"Lamp", value}, "feedback": M{"0": 1}})
	}))
	defer server.Close()
	a, z := net.Pipe()
	defer z.Close()
	z.SetDeadline(time.Now().Add(5 * time.Second))
	go session(a, Config{URL: server.URL, Key: "secret", Shape: "s", Hash: fmt.Sprintf("%x", sha256.Sum256(b))})
	dec := json.NewDecoder(z)
	enc := json.NewEncoder(z)
	click := false
	frames := 0
	for {
		var q M
		if err := dec.Decode(&q); err != nil {
			t.Fatal(err)
		}
		reply := M{"type": "ack"}
		switch q["type"] {
		case "register":
			reply["token"] = "foo"
			reply["layout"] = true
		case "poll_events":
			reply["app_open"] = true
			if click {
				reply["events"] = []M{{"kind": "client_act_0", "page": 0}}
				click = false
			}
		case "set_view":
			frames++
			got := q["texts"].([]any)[1]
			switch frames {
			case 1:
				if got != "Off" {
					t.Fatal(got)
				}
				click = true
			case 2:
				if got != "On" {
					t.Fatal(got)
				}
				close(predicted)
			case 3:
				select {
				case <-responded:
				default:
					t.Fatal("confirmation missing")
				}
				if (got == "On") != (mode == "confirmed") {
					t.Fatal(mode, got)
				}
				enc.Encode(reply)
				return
			}
		}
		enc.Encode(reply)
	}
}
