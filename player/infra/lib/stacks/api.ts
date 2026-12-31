import * as cdk from "aws-cdk-lib";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as apigw from "aws-cdk-lib/aws-apigateway";
import * as rds from "aws-cdk-lib/aws-rds";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as cloudfront from "aws-cdk-lib/aws-cloudfront";
import * as path from "path";
import { Construct } from "constructs";

interface ApiStackProps extends cdk.StackProps {
  cluster: rds.DatabaseCluster;
  databaseName: string;
  assetsBucket: s3.Bucket;
  assetsDistribution: cloudfront.Distribution;
}

export class ApiStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);

    const puzzlesHandler = new lambda.Function(this, "PuzzlesHandler", {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: "handlers/puzzles.handler",
      code: lambda.Code.fromAsset(path.join(__dirname, "../../../api/dist")),
      environment: {
        CLUSTER_ARN: props.cluster.clusterArn,
        SECRET_ARN: props.cluster.secret!.secretArn,
        DATABASE_NAME: props.databaseName,
      },
      // 29s = API Gateway's max integration timeout. Gives the DB layer's
      // resume-retry loop room to outlast an Aurora cold start (~10-25s).
      timeout: cdk.Duration.seconds(29),
      // Create/edit runs the solver gate synchronously under a 10s budget, and Lambda
      // scales CPU with memory: the 128MB default is ~1/14 of a core, which turned a
      // 0.6s LITS proof (50x64) into a timeout. 1769MB is one full vCPU.
      memorySize: 1769,
    });

    props.cluster.secret!.grantRead(puzzlesHandler);
    props.cluster.grantDataApiAccess(puzzlesHandler);

    const collectionsHandler = new lambda.Function(this, "CollectionsHandler", {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: "handlers/collections.handler",
      code: lambda.Code.fromAsset(path.join(__dirname, "../../../api/dist")),
      environment: {
        CLUSTER_ARN: props.cluster.clusterArn,
        SECRET_ARN: props.cluster.secret!.secretArn,
        DATABASE_NAME: props.databaseName,
        // A cover given as an outside URL is copied into the assets bucket on save.
        ASSETS_BUCKET: props.assetsBucket.bucketName,
        ASSETS_CDN_URL: `https://${props.assetsDistribution.distributionDomainName}`,
      },
      // 29s = API Gateway's max integration timeout. Gives the DB layer's
      // resume-retry loop room to outlast an Aurora cold start (~10-25s).
      timeout: cdk.Duration.seconds(29),
    });

    props.cluster.secret!.grantRead(collectionsHandler);
    props.assetsBucket.grantPut(collectionsHandler);
    props.cluster.grantDataApiAccess(collectionsHandler);

    const publishersHandler = new lambda.Function(this, "PublishersHandler", {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: "handlers/publishers.handler",
      code: lambda.Code.fromAsset(path.join(__dirname, "../../../api/dist")),
      environment: {
        CLUSTER_ARN: props.cluster.clusterArn,
        SECRET_ARN: props.cluster.secret!.secretArn,
        DATABASE_NAME: props.databaseName,
      },
      // 29s = API Gateway's max integration timeout. Gives the DB layer's
      // resume-retry loop room to outlast an Aurora cold start (~10-25s).
      timeout: cdk.Duration.seconds(29),
    });

    props.cluster.secret!.grantRead(publishersHandler);
    props.cluster.grantDataApiAccess(publishersHandler);

    // Question relay groups (docs/relay): admin CRUD over puzzle_relay_groups.
    const relayGroupsHandler = new lambda.Function(this, "RelayGroupsHandler", {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: "handlers/relay-groups.handler",
      code: lambda.Code.fromAsset(path.join(__dirname, "../../../api/dist")),
      environment: {
        CLUSTER_ARN: props.cluster.clusterArn,
        SECRET_ARN: props.cluster.secret!.secretArn,
        DATABASE_NAME: props.databaseName,
      },
      // 29s = API Gateway's max integration timeout. Gives the DB layer's
      // resume-retry loop room to outlast an Aurora cold start (~10-25s).
      timeout: cdk.Duration.seconds(29),
    });

    props.cluster.secret!.grantRead(relayGroupsHandler);
    props.cluster.grantDataApiAccess(relayGroupsHandler);

    const api = new apigw.RestApi(this, "PuzzleApi", {
      restApiName: "Puzzle Platform API",
      defaultCorsPreflightOptions: {
        allowOrigins: apigw.Cors.ALL_ORIGINS,
        allowMethods: apigw.Cors.ALL_METHODS,
      },
    });

    // Ensure 5xx/4xx Gateway errors include CORS headers so the browser can read them
    api.addGatewayResponse("GatewayDefault5xx", {
      type: apigw.ResponseType.DEFAULT_5XX,
      responseHeaders: {
        "Access-Control-Allow-Origin": "'*'",
      },
    });
    api.addGatewayResponse("GatewayDefault4xx", {
      type: apigw.ResponseType.DEFAULT_4XX,
      responseHeaders: {
        "Access-Control-Allow-Origin": "'*'",
      },
    });

    const puzzles = api.root.addResource("puzzles");
    const puzzleIntegration = new apigw.LambdaIntegration(puzzlesHandler);
    puzzles.addMethod("GET", puzzleIntegration);
    puzzles.addMethod("POST", puzzleIntegration);

    const singlePuzzle = puzzles.addResource("{id}");
    singlePuzzle.addMethod("GET", puzzleIntegration);
    singlePuzzle.addMethod("PATCH", puzzleIntegration);
    singlePuzzle.addMethod("DELETE", puzzleIntegration);

    const collections = api.root.addResource("collections");
    const collectionIntegration = new apigw.LambdaIntegration(collectionsHandler);
    collections.addMethod("GET", collectionIntegration);
    collections.addMethod("POST", collectionIntegration);

    // collections/{id}/{proxy} → e.g. GET /collections/3/manifest, the tiny
    // change-detection manifest the offline client diffs against its local copy.
    const singleCollection = collections.addResource("{id}");
    // PATCH /collections/{id}: the admin collection edit.
    singleCollection.addMethod("PATCH", collectionIntegration);
    const collectionSubResource = singleCollection.addResource("{proxy}");
    collectionSubResource.addMethod("GET", collectionIntegration);

    // Publishers: list / create, and edit / delete one (refused while it has collections).
    const publishers = api.root.addResource("publishers");
    const publisherIntegration = new apigw.LambdaIntegration(publishersHandler);
    publishers.addMethod("GET", publisherIntegration);
    publishers.addMethod("POST", publisherIntegration);
    const singlePublisher = publishers.addResource("{id}");
    singlePublisher.addMethod("PATCH", publisherIntegration);
    singlePublisher.addMethod("DELETE", publisherIntegration);

    // Relay groups: list a collection's / create, and read / extend or rename / delete one.
    const relayGroups = api.root.addResource("relay-groups");
    const relayGroupIntegration = new apigw.LambdaIntegration(relayGroupsHandler);
    relayGroups.addMethod("GET", relayGroupIntegration);
    relayGroups.addMethod("POST", relayGroupIntegration);
    const singleRelayGroup = relayGroups.addResource("{id}");
    singleRelayGroup.addMethod("GET", relayGroupIntegration);
    singleRelayGroup.addMethod("PATCH", relayGroupIntegration);
    singleRelayGroup.addMethod("DELETE", relayGroupIntegration);

    // Assets: mints presigned S3 PUT URLs so the browser can upload binaries
    // (e.g. cover images) directly to the assets bucket, then serves them back
    // through the CloudFront distribution at a stable public URL.
    const assetsHandler = new lambda.Function(this, "AssetsHandler", {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: "handlers/assets.handler",
      code: lambda.Code.fromAsset(path.join(__dirname, "../../../api/dist")),
      environment: {
        ASSETS_BUCKET: props.assetsBucket.bucketName,
        ASSETS_CDN_URL: `https://${props.assetsDistribution.distributionDomainName}`,
      },
      timeout: cdk.Duration.seconds(29),
    });

    props.assetsBucket.grantPut(assetsHandler);

    const assets = api.root.addResource("assets");
    const uploadUrl = assets.addResource("upload-url");
    uploadUrl.addMethod("POST", new apigw.LambdaIntegration(assetsHandler));

    const puzzleTypesHandler = new lambda.Function(this, "PuzzleTypesHandler", {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: "handlers/puzzle-types.handler",
      code: lambda.Code.fromAsset(path.join(__dirname, "../../../api/dist")),
      environment: {
        CLUSTER_ARN: props.cluster.clusterArn,
        SECRET_ARN: props.cluster.secret!.secretArn,
        DATABASE_NAME: props.databaseName,
      },
      // 29s = API Gateway's max integration timeout. Gives the DB layer's
      // resume-retry loop room to outlast an Aurora cold start (~10-25s).
      timeout: cdk.Duration.seconds(29),
    });

    props.cluster.secret!.grantRead(puzzleTypesHandler);
    props.cluster.grantDataApiAccess(puzzleTypesHandler);

    const puzzleTypes = api.root.addResource("puzzle-types");
    puzzleTypes.addMethod("GET", new apigw.LambdaIntegration(puzzleTypesHandler));

    const attemptsHandler = new lambda.Function(this, "AttemptsHandler", {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: "handlers/attempts.handler",
      code: lambda.Code.fromAsset(path.join(__dirname, "../../../api/dist")),
      environment: {
        CLUSTER_ARN: props.cluster.clusterArn,
        SECRET_ARN: props.cluster.secret!.secretArn,
        DATABASE_NAME: props.databaseName,
      },
      // 29s = API Gateway's max integration timeout. Gives the DB layer's
      // resume-retry loop room to outlast an Aurora cold start (~10-25s).
      timeout: cdk.Duration.seconds(29),
    });

    props.cluster.secret!.grantRead(attemptsHandler);
    props.cluster.grantDataApiAccess(attemptsHandler);

    const profileHandler = new lambda.Function(this, "ProfileHandler", {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: "handlers/profile.handler",
      code: lambda.Code.fromAsset(path.join(__dirname, "../../../api/dist")),
      environment: {
        CLUSTER_ARN: props.cluster.clusterArn,
        SECRET_ARN: props.cluster.secret!.secretArn,
        DATABASE_NAME: props.databaseName,
      },
      // 29s = API Gateway's max integration timeout. Gives the DB layer's
      // resume-retry loop room to outlast an Aurora cold start (~10-25s).
      timeout: cdk.Duration.seconds(29),
    });

    props.cluster.secret!.grantRead(profileHandler);
    props.cluster.grantDataApiAccess(profileHandler);

    const profile = api.root.addResource("profile");
    const profileIntegration = new apigw.LambdaIntegration(profileHandler);
    profile.addMethod("GET", profileIntegration);
    // Periodic missions (current day/week/month), served by the profile Lambda.
    const missions = profile.addResource("missions");
    missions.addMethod("GET", profileIntegration);
    // Swap one changeable mission for another, once per period.
    missions.addResource("refresh").addMethod("POST", profileIntegration);
    // XP, level and per-type mastery, counted from solves and missions.
    profile.addResource("xp").addMethod("GET", profileIntegration);
    // The player's focus collection (lib/campaigns.ts): read and pick.
    const focus = profile.addResource("focus");
    focus.addMethod("GET", profileIntegration);
    focus.addMethod("PUT", profileIntegration);

    // Per-day activity by puzzle type over a date range (heat map, missions).
    const historyHandler = new lambda.Function(this, "HistoryHandler", {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: "handlers/history.handler",
      code: lambda.Code.fromAsset(path.join(__dirname, "../../../api/dist")),
      environment: {
        CLUSTER_ARN: props.cluster.clusterArn,
        SECRET_ARN: props.cluster.secret!.secretArn,
        DATABASE_NAME: props.databaseName,
      },
      // 29s = API Gateway's max integration timeout. Gives the DB layer's
      // resume-retry loop room to outlast an Aurora cold start (~10-25s).
      timeout: cdk.Duration.seconds(29),
    });

    props.cluster.secret!.grantRead(historyHandler);
    props.cluster.grantDataApiAccess(historyHandler);

    const history = api.root.addResource("history");
    history.addMethod("GET", new apigw.LambdaIntegration(historyHandler));

    const attempts = api.root.addResource("attempts");
    const attemptIntegration = new apigw.LambdaIntegration(attemptsHandler);
    attempts.addMethod("GET", attemptIntegration);
    attempts.addMethod("POST", attemptIntegration);

    const singleAttempt = attempts.addResource("{id}");
    const attemptSubResource = singleAttempt.addResource("{proxy}");
    attemptSubResource.addMethod("GET", attemptIntegration);
    attemptSubResource.addMethod("POST", attemptIntegration);

    // Offline sync for the Android client. POST pushes a whole offline session
    // (attempts + snapshots) in one request, idempotent by client UUID; GET pulls
    // every progress change since the client's cursor.
    const syncHandler = new lambda.Function(this, "SyncHandler", {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: "handlers/sync.handler",
      code: lambda.Code.fromAsset(path.join(__dirname, "../../../api/dist")),
      environment: {
        CLUSTER_ARN: props.cluster.clusterArn,
        SECRET_ARN: props.cluster.secret!.secretArn,
        DATABASE_NAME: props.databaseName,
      },
      // 29s = API Gateway's max integration timeout. Gives the DB layer's
      // resume-retry loop room to outlast an Aurora cold start (~10-25s).
      timeout: cdk.Duration.seconds(29),
    });

    props.cluster.secret!.grantRead(syncHandler);
    props.cluster.grantDataApiAccess(syncHandler);

    // Post-deploy solver backfill (handlers/backfill.ts). Not on API Gateway: the deploy
    // workflow invokes it directly after each deploy, so puzzles of a newly registered
    // solver type get their verdict and solution. 15 minutes is Lambda's maximum; the
    // handler stops starting puzzles a minute before it and the next deploy finishes up.
    const solverBackfillHandler = new lambda.Function(this, "SolverBackfillHandler", {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: "handlers/backfill.handler",
      code: lambda.Code.fromAsset(path.join(__dirname, "../../../api/dist")),
      environment: {
        CLUSTER_ARN: props.cluster.clusterArn,
        SECRET_ARN: props.cluster.secret!.secretArn,
        DATABASE_NAME: props.databaseName,
      },
      timeout: cdk.Duration.minutes(15),
      // One full vCPU, as for the puzzles handler: the solver is CPU-bound.
      memorySize: 1769,
    });

    props.cluster.secret!.grantRead(solverBackfillHandler);
    props.cluster.grantDataApiAccess(solverBackfillHandler);

    // A puzzle saved past a gate timeout ("create anyway") is retried in the background
    // with the backfill's 5-minute budget (api/src/lib/settleLater.ts).
    puzzlesHandler.addEnvironment("BACKFILL_FUNCTION_NAME", solverBackfillHandler.functionName);
    solverBackfillHandler.grantInvoke(puzzlesHandler);

    const sync = api.root.addResource("sync");
    const syncIntegration = new apigw.LambdaIntegration(syncHandler);
    sync.addMethod("POST", syncIntegration);
    // Incremental pull of the player's progress changed since a cursor.
    sync.addMethod("GET", syncIntegration);

    // Parser Lambda — container-based with Function URL (bypasses APIGW 29s timeout)
    const parserHandler = new lambda.DockerImageFunction(this, "OcrParserHandler", {
      code: lambda.DockerImageCode.fromImageAsset(
        path.join(__dirname, "../../../../"),
        { file: "parsers/Dockerfile" }
      ),
      timeout: cdk.Duration.minutes(2),
      // Lambda allocates ~1 vCPU per 1769 MB; the CPU-bound half of parsing
      // (OpenCV grid detection, EasyOCR) was starved at 2048 MB (~1.16 vCPU) and
      // blew the 2-minute timeout on ~10 MP boards. 3008 MB (~1.7 vCPU) is the
      // most this account allows without a Lambda memory quota increase (default
      // ceiling); request an increase to reach the ~5300 MB / 3 vCPU we'd prefer.
      // Duration drops roughly proportionally, so the extra GB-seconds are
      // largely offset.
      memorySize: 3008,
      environment: {
        GEMINI_API_KEY: this.node.tryGetContext("geminiApiKey") ?? "",
      },
    });

    const parserUrl = parserHandler.addFunctionUrl({
      authType: lambda.FunctionUrlAuthType.NONE,
      cors: {
        allowedOrigins: ["*"],
        allowedMethods: [lambda.HttpMethod.POST],
        allowedHeaders: ["Content-Type"],
      },
    });

    new cdk.CfnOutput(this, "ApiUrl", {
      value: api.url,
    });

    new cdk.CfnOutput(this, "ParserUrl", {
      value: parserUrl.url,
    });

    new cdk.CfnOutput(this, "SolverBackfillFunction", {
      value: solverBackfillHandler.functionName,
    });
  }
}
