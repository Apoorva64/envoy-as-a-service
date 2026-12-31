# syntax=docker/dockerfile:1

FROM golang:1.26 AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY cmd cmd
COPY internal internal
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/edge-platform-controller ./cmd/edge-platform-controller \
 && CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/edge-session-service ./cmd/edge-session-service

FROM gcr.io/distroless/static-debian12:nonroot AS platform-controller
COPY --from=build /out/edge-platform-controller /edge-platform-controller
USER 65532:65532
ENTRYPOINT ["/edge-platform-controller"]

FROM gcr.io/distroless/static-debian12:nonroot AS session-service
COPY --from=build /out/edge-session-service /edge-session-service
USER 65532:65532
ENTRYPOINT ["/edge-session-service"]
