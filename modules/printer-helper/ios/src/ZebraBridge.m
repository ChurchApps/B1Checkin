#import "ZebraBridge.h"
#import "NetworkDiscoverer.h"
#import "DiscoveredPrinter.h"
#import "TcpPrinterConnection.h"
#import "ZebraPrinter.h"
#import "ZebraPrinterFactory.h"
#import "GraphicsUtil.h"
#import "SGD.h"

// A size setting in printer dots, or 0 when the printer does not say.
static CGFloat dots(NSString *setting, TcpPrinterConnection *connection) {
    NSString *answer = [SGD GET:setting withPrinterConnection:connection error:nil];
    return [[answer stringByTrimmingCharactersInSet:[NSCharacterSet characterSetWithCharactersInString:@"\" \r\n"]] integerValue];
}

@implementation ZebraBridge

+ (NSArray<NSString *> *)discoverPrintersWithTimeout:(NSInteger)timeoutMs {
    NSError *error = nil;
    NSArray *printers = [NetworkDiscoverer localBroadcastWithTimeout:timeoutMs error:&error];
    if (error != nil || printers == nil) {
        return @[];
    }
    NSMutableArray<NSString *> *result = [NSMutableArray array];
    for (DiscoveredPrinter *p in printers) {
        if (p.address.length > 0) {
            [result addObject:p.address];
        }
    }
    return result;
}

+ (NSString *)printImage:(CGImageRef)image toIp:(NSString *)ip port:(NSInteger)port {
    if (ip.length == 0) {
        return @"No printer IP";
    }
    TcpPrinterConnection *connection = [[TcpPrinterConnection alloc] initWithAddress:ip andWithPort:port];
    if (![connection open]) {
        return [NSString stringWithFormat:@"Could not connect to %@", ip];
    }
    NSError *error = nil;
    id<ZebraPrinter, NSObject> printer = [ZebraPrinterFactory getInstance:connection error:&error];
    if (error != nil || printer == nil) {
        [connection close];
        return error.localizedDescription ?: @"Failed to create printer instance";
    }
    // An image wider than the print head would be cut off, so shrink it to the media.
    CGFloat width = CGImageGetWidth(image), height = CGImageGetHeight(image), scale = 1;
    CGFloat printWidth = dots(@"ezpl.print_width", connection), labelLength = dots(@"zpl.label_length", connection);
    if (printWidth > 0) scale = MIN(scale, printWidth / width);
    if (labelLength > 0) scale = MIN(scale, labelLength / height);
    BOOL success = [[printer getGraphicsUtil]
                    printImage:image
                    atX:0
                    atY:0
                    withWidth:(NSInteger)(width * scale)
                    withHeight:(NSInteger)(height * scale)
                    andIsInsideFormat:NO
                    error:&error];
    [connection close];
    if (!success || error != nil) {
        return error.localizedDescription ?: @"Print failed";
    }
    return nil;
}

@end
