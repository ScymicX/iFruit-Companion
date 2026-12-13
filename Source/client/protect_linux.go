// Linux is used exclusively for protocol tests.
package main

import "errors"

func protect([]byte, bool) ([]byte, error) { return nil, errors.New("Windows required") }
