SHELL := /usr/bin/env bash
GO ?= go
KYVERNO ?= kyverno
IMAGE ?= ghcr.io/example/edge-platform/edge-platform-controller:0.1.0

.PHONY: all test test-race build manifests policies-compile validate validate-with-policies fmt vet portal-lint portal-build provision-project

all: validate build

test:
	$(GO) test ./... -count=1

test-race:
	$(GO) test -race ./... -count=1

fmt:
	gofmt -w cmd internal

vet:
	$(GO) vet ./...

build:
	mkdir -p bin
	$(GO) build -o bin/edge-platform-controller ./cmd/edge-platform-controller
	$(GO) build -o bin/edge-session-service ./cmd/edge-session-service

manifests:
	kubectl kustomize foundation/paris >/dev/null
	kubectl kustomize tenants/paris/retail >/dev/null
	kubectl kustomize argocd >/dev/null
	kubectl kustomize observability/paris >/dev/null
	kubectl kustomize optional/session-service >/dev/null

policies-compile:
	KYVERNO="$(KYVERNO)" ./scripts/check-policies.sh

validate: manifests test vet

validate-with-policies: validate policies-compile

portal-lint:
	cd portal && npm run lint

portal-build:
	cd portal && npm run build

provision-project:
	./scripts/provision-project.sh "$(TENANT)" "$(NAMESPACE)"
