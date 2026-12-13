package main

import (
	"bufio"
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"time"
)

type M = map[string]any
type Config struct{ URL, Key, Shape, Hash string }
type View struct {
	Page       int
	Texts      []string
	Feedback   map[int]int
	Rev, Shape string
	Layout     json.RawMessage
	Sync       bool
}
type Event struct {
	Kind string
	Page *int
}
type Reply struct {
	Token, Code, Type string
	Layout            bool
	Open              bool `json:"app_open"`
	Events            []Event
}

var httpClient = http.Client{Timeout: 5 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}

func (c Config) call(m M) (v View, err error) {
	b, _ := json.Marshal(m)
	req, err := http.NewRequest("POST", c.URL+"/api/ifruit_companion/v1", bytes.NewReader(b))
	if err != nil {
		return v, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-iFruit-Key", c.Key)
	resp, err := httpClient.Do(req)
	if err != nil {
		return v, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return v, fmt.Errorf("HA: %s", resp.Status)
	}
	err = json.NewDecoder(io.LimitReader(resp.Body, 131072)).Decode(&v)
	return
}
func setup(file string, c Config) error {
	in := bufio.NewReader(os.Stdin)
	if c.Key != "" {
		fmt.Println("Already paired. Press Enter to sync your saved layout, or paste a new pairing string.")
	} else {
		fmt.Println("In Home Assistant, open iFruit Companion. Save the layout and expand Pair Windows client.")
		fmt.Println("Choose Generate pairing string. Paste it here and press Enter.")
	}
	line, _ := in.ReadString('\n')
	line = strings.TrimSpace(line)
	if line != "" {
		p := strings.SplitN(line, "|", 2)
		if len(p) != 2 {
			return errors.New("Invalid pairing string")
		}
		c.URL = strings.TrimRight(p[0], "/")
		c.Key = p[1]
	}
	u, err := url.Parse(c.URL)
	if err != nil || u.Hostname() == "" || u.User != nil || u.Path != "" || u.RawQuery != "" || u.Fragment != "" || len(c.Key) < 40 {
		return errors.New("Check the URL and pairing key")
	}
	if u.Scheme != "https" {
		ip := net.ParseIP(u.Hostname())
		if u.Scheme != "http" || !(ip.IsPrivate() || ip.IsLoopback()) {
			return errors.New("Use HTTPS or a private IP address")
		}
		fmt.Println("HTTP sends the key in plain text. Use only on a trusted network. Type YES to continue.")
		ok, _ := in.ReadString('\n')
		if strings.TrimSpace(ok) != "YES" {
			return errors.New("Cancelled")
		}
	}
	v, err := c.call(M{"setup": true})
	if err != nil {
		return err
	}
	if len(v.Layout) == 0 || v.Shape == "" {
		return errors.New("Missing layout")
	}
	c.Shape = v.Shape
	c.Hash = fmt.Sprintf("%x", sha256.Sum256(v.Layout))
	b, _ := json.Marshal(c)
	enc, err := protect(b, true)
	if err != nil {
		return err
	}
	if err = os.MkdirAll(filepath.Dir(file), 0700); err != nil {
		return err
	}
	if err = os.WriteFile("layout.json", v.Layout, 0600); err != nil {
		return err
	}
	return os.WriteFile(file, enc, 0600)
}
func action(batch Reply, v View) (int, bool) {
	if !batch.Open || v.Rev == "" {
		return 0, false
	}
	for _, e := range batch.Events {
		if e.Page != nil && *e.Page == v.Page {
			suffix, found := strings.CutPrefix(e.Kind, "client_act_")
			if n, err := strconv.Atoi(suffix); found && err == nil && n >= 0 && n < 12 && strconv.Itoa(n) == suffix {
				return n, true
			}
		}
	}
	return 0, false
}
func predict(v View, id int) ([]string, bool) {
	slot, ok := v.Feedback[id]
	if !ok || slot < 0 || slot >= len(v.Texts) {
		return nil, false
	}
	next := slices.Clone(v.Texts)
	switch next[slot] {
	case "On":
		next[slot] = "Off"
	case "Off":
		next[slot] = "On"
	default:
		return nil, false
	}
	return next, true
}

func session(conn net.Conn, c Config) error {
	defer conn.Close()
	input := json.NewDecoder(conn)
	out := json.NewEncoder(conn)
	out.SetEscapeHTML(false)
	token := ""
	send := func(kind string, m M) (r Reply, err error) {
		conn.SetDeadline(time.Now().Add(3 * time.Second))
		m["v"] = 1
		m["slug"] = "ha_companion"
		m["type"] = kind
		if token != "" {
			m["token"] = token
		}
		if err = out.Encode(m); err != nil {
			return
		}
		err = input.Decode(&r)
		if r.Code == "unauthorized" {
			os.Exit(0)
		}
		if r.Type == "error" {
			err = errors.New(r.Code)
		}
		return
	}
	reg, err := send("register", M{"name": "Home Assistant", "version": "0.9.3"})
	if err != nil {
		return err
	}
	token = reg.Token
	if !reg.Layout {
		send("set_text", M{"slot": 0, "value": "Update iFruit host"})
		return nil
	}
	b, _ := os.ReadFile("layout.json")
	var layout struct {
		Rows  []string
		Pages [][]string
	}
	json.Unmarshal(b, &layout)
	if len(layout.Pages) == 0 {
		return nil
	}
	status := func(s string) error {
		f := append([]string(nil), layout.Pages[0]...)
		if len(f) > 0 {
			f[0] = s
		}
		_, e := send("set_view", M{"page": 0, "texts": f})
		return e
	}
	if c.Key == "" || fmt.Sprintf("%x", sha256.Sum256(b)) != c.Hash {
		status("Run Setup.cmd")
		return nil
	}
	opened := false
	var view View
	var next time.Time
	busy := false
	var pending Reply
	var until time.Time
	var pendingRev string
	sendingAction := false
	optimistic := false
	type Result struct {
		v   View
		err error
	}
	results := make(chan Result, 1)
	for {
		batch, e := send("poll_events", M{})
		if e != nil {
			return e
		}
		if batch.Open && !opened {
			next = time.Time{}
		}
		opened = batch.Open
		if !batch.Open || time.Now().After(until) || view.Rev != pendingRev {
			pending = Reply{}
		}
		if busy && !sendingAction {
			if _, ok := action(batch, view); ok {
				pending = batch
				pendingRev = view.Rev
				until = time.Now().Add(700 * time.Millisecond)
			}
		}
		if !busy {
			id, click := action(batch, view)
			if !click {
				id, click = action(pending, view)
			}
			pending = Reply{}
			sendingAction = click
			if click || time.Now().After(next) {
				m := M{"page": view.Page, "shape": c.Shape}
				if click {
					if texts, ok := predict(view, id); ok {
						if _, err = send("set_view", M{"page": view.Page, "texts": texts}); err != nil {
							return err
						}
						optimistic = true
					}
					m["action"] = id
					m["rev"] = view.Rev
				}
				busy = true
				go func() { v, e := c.call(m); results <- Result{v, e} }()
			}
		}
		select {
		case res := <-results:
			busy = false
			next = time.Now().Add(time.Second)
			if !batch.Open {
				next = time.Now().Add(10 * time.Second)
			}
			if optimistic && (res.err != nil || (!res.v.Sync && res.v.Rev == "")) {
				if _, err = send("set_view", M{"page": view.Page, "texts": view.Texts}); err != nil {
					return err
				}
				next = time.Now().Add(250 * time.Millisecond)
				pending = Reply{}
			} else if res.err != nil || res.v.Sync || res.v.Rev == "" {
				msg := "HA offline / check setup"
				if res.err != nil && res.err.Error() == "HA: 409 Conflict" {
					msg = "Unavailable / refresh"
				}
				if res.v.Sync {
					msg = "Sync via Setup.cmd"
				}
				if err = status(msg); err != nil {
					return err
				}
				view = View{}
			} else {
				v := res.v
				if optimistic || v.Page != view.Page || !slices.Equal(v.Texts, view.Texts) || view.Rev != v.Rev {
					if _, err = send("set_view", M{"page": v.Page, "texts": v.Texts}); err != nil {
						return err
					}
				}
				view = v
			}
			optimistic = false
		default:
		}
		if opened {
			time.Sleep(50 * time.Millisecond)
		} else {
			time.Sleep(200 * time.Millisecond)
		}
	}
}
func main() {
	exe, _ := os.Executable()
	os.Chdir(filepath.Dir(exe))
	file := filepath.Join(os.Getenv("LOCALAPPDATA"), "iFruitCompanion", "link.bin")
	var c Config
	if b, e := os.ReadFile(file); e == nil {
		if plain, e := protect(b, false); e == nil {
			json.Unmarshal(plain, &c)
		}
	}
	if len(os.Args) > 1 && os.Args[1] == "setup" {
		if err := setup(file, c); err != nil {
			fmt.Println(err)
			os.Exit(1)
		}
		fmt.Println("Connected. Start VODKA and open the iFruit Store.")
		return
	}
	for {
		conn, e := net.DialTimeout("tcp", "127.0.0.1:9121", 2*time.Second)
		if e == nil && session(conn, c) == nil {
			return
		}
		time.Sleep(2 * time.Second)
	}
}
