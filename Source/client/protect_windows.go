package main

import (
	"errors"
	"syscall"
	"unsafe"
)

type blob struct {
	size uint32
	data *byte
}

func protect(b []byte, encrypt bool) ([]byte, error) {
	if len(b) == 0 {
		return nil, errors.New("empty")
	}
	in := blob{uint32(len(b)), &b[0]}
	var out blob
	name := "CryptProtectData"
	if !encrypt {
		name = "CryptUnprotectData"
	}
	r, _, err := syscall.NewLazyDLL("crypt32.dll").NewProc(name).Call(uintptr(unsafe.Pointer(&in)), 0, 0, 0, 0, 1, uintptr(unsafe.Pointer(&out)))
	if r == 0 {
		return nil, err
	}
	defer syscall.LocalFree(syscall.Handle(unsafe.Pointer(out.data)))
	return append([]byte(nil), unsafe.Slice(out.data, out.size)...), nil
}
